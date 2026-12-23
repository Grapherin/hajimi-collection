import ExpoModulesCore
import MapKit
import UIKit

public final class EncounterMapModule: Module {
  public func definition() -> ModuleDefinition {
    Name("EncounterMap")
    Function("gridVersion") { 1 }
    Function("markerVersion") { 1 }
    View(EncounterMapView.self) {
      Events("onPickArea", "onOpenArea", "onMapFailure", "onMapReady", "onProjection")
      Prop("scene") { (view: EncounterMapView, raw: String) in
        view.apply(raw)
      }
    }
  }
}

// No names, ticket IDs, images, addresses or notes cross the native bridge.
private struct MapScene: Decodable, Equatable {
  let dots: [[Int]]
  let focus: [Int]?
  let proposal: [Int]?
  let editing: Bool
}

private final class AreaPin: MKPointAnnotation {
  var cell: [Int] = []
  var count = 0
}

final class EncounterMapView: ExpoView, MKMapViewDelegate {
  private let map = MKMapView(frame: .zero)
  private var scene: MapScene?
  private var positioned = false
  let onPickArea = EventDispatcher()
  let onOpenArea = EventDispatcher()
  let onMapFailure = EventDispatcher()
  let onMapReady = EventDispatcher()
  let onProjection = EventDispatcher()
  private var moving = false

  // The marker fallback remains visible while the map moves. Only return the
  // already rounded cell and viewport percentages, never the map camera.
  private func projectPins() {
    guard !moving, scene?.editing == false, !map.bounds.isEmpty else { return }
    var points = [[Double]]()
    for case let pin as AreaPin in map.annotations where pin.cell.count == 2 {
      guard map.view(for: pin) != nil else { continue }
      let pt = map.convert(pin.coordinate, toPointTo: map)
      guard map.bounds.contains(pt) else { continue }
      points.append([Double(pin.cell[0]), Double(pin.cell[1]),
                     Double(100 * pt.x / map.bounds.width), Double(100 * pt.y / map.bounds.height)])
    }
    onProjection(["points": points])
  }

  func mapView(_ mapView: MKMapView, regionWillChangeAnimated animated: Bool) {
    moving = true
    onProjection(["points": [[Double]]()])
  }

  func mapView(_ mapView: MKMapView, regionDidChangeAnimated animated: Bool) {
    moving = false
    projectPins()
  }

  func mapView(_ mapView: MKMapView, didAdd views: [MKAnnotationView]) {
    projectPins()
  }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    map.showsUserLocation = false
    map.isPitchEnabled = false
    map.isRotateEnabled = false
    map.pointOfInterestFilter = .excludingAll
    map.delegate = self
    addSubview(map)
    let hold = UILongPressGestureRecognizer(target: self, action: #selector(pick(_:)))
    map.addGestureRecognizer(hold)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    let resized = map.bounds.size != bounds.size
    map.frame = bounds
    positionIfReady()
    if resized { projectPins() }
  }

  private func coordinate(_ cell: [Int]) -> CLLocationCoordinate2D? {
    guard cell.count == 2, (-8500...8500).contains(cell[0]),
          (-18000..<18000).contains(cell[1]) else { return nil }
    return CLLocationCoordinate2D(latitude: Double(cell[0]) / 100, longitude: Double(cell[1]) / 100)
  }

  func apply(_ raw: String) {
    guard let next = try? JSONDecoder().decode(MapScene.self, from: Data(raw.utf8)) else {
      onMapFailure([:])
      return
    }
    if scene == next { return }
    scene = next
    map.removeAnnotations(map.annotations)
    var pins: [AreaPin] = []
    for dot in next.dots where dot.count == 3 && dot[2] > 0 {
      let cell = [dot[0], dot[1]]
      guard cell != next.proposal, let point = coordinate(cell) else { continue }
      let pin = AreaPin()
      pin.coordinate = point
      pin.cell = cell
      pin.count = dot[2]
      pins.append(pin)
    }
    if let cell = next.proposal, let point = coordinate(cell) {
      let pin = AreaPin()
      pin.coordinate = point
      pin.cell = cell
      pins.append(pin)
    }
    map.addAnnotations(pins)
    positionIfReady()
  }

  private func positionIfReady() {
    guard !positioned, let scene, !bounds.isEmpty else { return }
    positioned = true
    if let focus = scene.focus, let center = coordinate(focus) {
      map.setRegion(MKCoordinateRegion(center: center, latitudinalMeters: 6000,
                                      longitudinalMeters: 6000), animated: false)
    } else if map.annotations.count > 1 {
      map.showAnnotations(map.annotations, animated: false)
    } else if let center = map.annotations.first?.coordinate {
      map.setRegion(MKCoordinateRegion(center: center, latitudinalMeters: 16000,
                                      longitudinalMeters: 16000), animated: false)
    } else {
      // Fixed overview. No location services, geocoding or address queries.
      map.setRegion(MKCoordinateRegion(center: .init(latitude: 35, longitude: 105),
                                      span: .init(latitudeDelta: 48, longitudeDelta: 60)), animated: false)
    }
  }

  @objc private func pick(_ gesture: UILongPressGestureRecognizer) {
    guard gesture.state == .began, scene?.editing == true else { return }
    guard map.region.span.latitudeDelta < 1 else {
      onPickArea(["zoomIn": true])
      return
    }
    let point = map.convert(gesture.location(in: map), toCoordinateFrom: map)
    guard CLLocationCoordinate2DIsValid(point), abs(point.latitude) <= 85 else { return }
    let lat = Int((point.latitude * 100).rounded())
    let lon = Int((point.longitude * 100).rounded())
    // Round before the event. Do not log or retain the precise touch.
    onPickArea(["latE2": lat, "lonE2": lon == 18000 ? -18000 : lon])
  }

  func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
    guard let pin = annotation as? AreaPin else { return nil }
    let marker = mapView.dequeueReusableAnnotationView(withIdentifier: "area") as? MKMarkerAnnotationView
      ?? MKMarkerAnnotationView(annotation: pin, reuseIdentifier: "area")
    marker.annotation = pin
    marker.canShowCallout = false
    marker.markerTintColor = pin.count == 0 ? .systemOrange :
      UIColor(red: 0.09, green: 0.09, blue: 0.08, alpha: 1)
    marker.glyphText = pin.count == 0 ? "+" : (pin.count > 99 ? "99+" : String(pin.count))
    marker.accessibilityLabel = pin.count == 0 ? "待保存区域" : "本区域有\(pin.count)次相遇"
    return marker
  }

  func mapView(_ mapView: MKMapView, didSelect view: MKAnnotationView) {
    guard let pin = view.annotation as? AreaPin, pin.count > 0 else { return }
    mapView.deselectAnnotation(pin, animated: false)
    if scene?.editing != true {
      onOpenArea(["latE2": pin.cell[0], "lonE2": pin.cell[1]])
    }
  }

  func mapViewDidFailLoadingMap(_ mapView: MKMapView, withError error: Error) {
    if (error as NSError).code != NSURLErrorCancelled { onMapFailure([:]) }
  }

  func mapViewDidFinishRenderingMap(_ mapView: MKMapView, fullyRendered: Bool) {
    if fullyRendered { onMapReady([:]); projectPins() }
  }
}
