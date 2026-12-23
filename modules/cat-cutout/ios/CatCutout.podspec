Pod::Spec.new do |s|
  s.name           = 'CatCutout'
  s.version        = '1.0.0'
  s.summary        = 'On-device subject lifting for the local cat wallet'
  s.homepage       = 'https://developer.apple.com/documentation/vision'
  s.author         = 'Hajimi Collection'
  s.license        = { :file => '../../../LICENSE' }
  s.source         = { :path => '.' }
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision', 'ImageIO', 'CoreImage', 'CoreGraphics', 'MapKit', 'Photos', 'PhotosUI'
  s.source_files = '*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
