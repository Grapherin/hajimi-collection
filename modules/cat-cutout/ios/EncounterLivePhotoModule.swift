import ExpoModulesCore
import Foundation
import Photos
import PhotosUI
import UIKit

public final class EncounterLivePhotoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("EncounterLivePhoto")
    Function("inlineVersion") { 1 }
    // The user explicitly opted into recovering just the picker result.
    AsyncFunction("selectedPair") { (identifier: String) async throws -> [String: Any]? in
      let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
      guard status == .limited || status == .authorized, !identifier.isEmpty,
            let cache = self.appContext?.config.cacheDirectory,
            let asset = PHAsset.fetchAssets(withLocalIdentifiers: [identifier], options: nil).firstObject,
            asset.localIdentifier == identifier, asset.mediaType == .image else { return nil }
      guard asset.mediaSubtypes.contains(.photoLive) else { return ["id": identifier] }
      let resources = PHAssetResource.assetResources(for: asset)
      let unavailable: [String: Any] = ["id": identifier, "mediaSubtypes": ["livePhoto"]]
      guard let still = resources.first(where: { $0.type == .photo }),
            let movie = resources.first(where: { $0.type == .pairedVideo }) else { return unavailable }
      let ext = (still.originalFilename as NSString).pathExtension.lowercased()
      let movieExt = (movie.originalFilename as NSString).pathExtension.lowercased()
      guard ["heic", "heif", "jpg", "jpeg"].contains(ext),
            ["mov", "mp4", "m4v"].contains(movieExt) else { return unavailable }
      let base = cache.appendingPathComponent("live-" + UUID().uuidString)
      let photoURL = base.appendingPathExtension(ext)
      let videoURL = base.appendingPathExtension(movieExt)
      let options = PHAssetResourceRequestOptions()
      options.isNetworkAccessAllowed = false
      let manager = PHAssetResourceManager.default()
      do {
        try await manager.writeData(for: still, toFile: photoURL, options: options)
        try await manager.writeData(for: movie, toFile: videoURL, options: options)
      } catch {
        try? FileManager.default.removeItem(at: photoURL)
        try? FileManager.default.removeItem(at: videoURL)
        return unavailable
      }
      return ["id": identifier, "originalUri": photoURL.absoluteString,
              "pairedVideoAsset": ["uri": videoURL.absoluteString, "mediaType": "pairedVideo"]]
    }
    View(EncounterLivePhotoView.self) {
      Events("onPairError")
      Prop("pair") { (view: EncounterLivePhotoView, raw: String) in
        view.apply(raw)
      }
    }
  }
}

// Mounted only for a visible, settled reverse. The JS still stays underneath
// until both resources are decoded. Never present a controller over the card.
final class EncounterLivePhotoView: ExpoView {
  let onPairError = EventDispatcher()
  private let photo = PHLivePhotoView(frame: .zero)
  private var resources: [URL] = []
  private var requestID: PHLivePhotoRequestID?
  private var generation = 0
  private var started = false
  private var source: String?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
    clipsToBounds = true
    photo.isHidden = true
    photo.isMuted = true
    photo.contentMode = .scaleAspectFit
    photo.isUserInteractionEnabled = false
    addSubview(photo)
    NotificationCenter.default.addObserver(self, selector: #selector(stop),
      name: UIApplication.willResignActiveNotification, object: nil)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    photo.frame = bounds
    startIfReady()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil { stop() } else { startIfReady() }
  }

  func apply(_ raw: String) {
    guard source != raw else { return }
    stop()
    source = raw
    resources = []
    guard let names = try? JSONDecoder().decode([String].self, from: Data(raw.utf8)),
          names.count == 2,
          let documents = appContext?.config.documentDirectory?.resolvingSymlinksInPath() else {
      onPairError([:]); return
    }
    let folder = documents.appendingPathComponent("meow-moments", isDirectory: true)
    func resource(_ name: String, _ extensions: [String]) -> URL? {
      guard name.range(of: #"^[1-9][0-9]*-[1-9][0-9]*\.[a-z0-9]+$"#, options: .regularExpression) != nil else { return nil }
      let url = folder.appendingPathComponent(name)
      guard url.resolvingSymlinksInPath().path == url.path, extensions.contains(url.pathExtension),
            FileManager.default.isReadableFile(atPath: url.path) else { return nil }
      return url
    }
    guard let still = resource(names[0], ["heic", "heif", "jpg", "jpeg"]),
          let clip = resource(names[1], ["mov", "mp4", "m4v"]),
          still.deletingPathExtension() == clip.deletingPathExtension() else {
      onPairError([:]); return
    }
    resources = [still, clip]
    startIfReady()
  }

  @objc private func stop() {
    generation += 1
    if let id = requestID { PHLivePhoto.cancelRequest(withRequestID: id) }
    requestID = nil
    started = false
    photo.stopPlayback()
    photo.livePhoto = nil
    photo.isHidden = true
  }

  private func startIfReady() {
    guard !started, resources.count == 2, let window, !bounds.isEmpty,
          UIApplication.shared.applicationState == .active, !UIAccessibility.isReduceMotionEnabled else { return }
    started = true
    let token = generation
    let scale = window.traitCollection.displayScale
    let size = CGSize(width: bounds.width * scale, height: bounds.height * scale)
    requestID = PHLivePhoto.request(withResourceFileURLs: resources, placeholderImage: nil,
                                    targetSize: size, contentMode: .aspectFit) { [weak self] result, info in
      if (info[PHLivePhotoInfoIsDegradedKey] as? Bool) == true { return }
      DispatchQueue.main.async {
        guard let self, self.generation == token, self.window != nil, self.requestID != nil else { return }
        self.requestID = nil
        guard let result else { self.onPairError([:]); return }
        guard UIApplication.shared.applicationState == .active, !UIAccessibility.isReduceMotionEnabled else { return }
        self.photo.livePhoto = result
        self.photo.isHidden = false
        self.photo.startPlayback(with: .full)
      }
    }
  }
}
