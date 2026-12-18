Pod::Spec.new do |s|
  s.name           = 'KomiPadNative'
  s.version        = '1.0.0'
  s.summary        = 'Native iPadOS archive extraction (CBZ/CBR), PDFKit rendering, and CoreGraphics pixel sampling for KomiPad.'
  s.description    = 'Local Expo Module providing ZIPFoundation, UnrarKit, PDFKit, and CoreGraphics bridges for KomiPad.'
  s.author         = 'KomiPad'
  s.homepage       = 'https://github.com/komipad/komipad'
  s.platforms      = { :ios => '16.0' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'ZIPFoundation', '~> 0.9'
  s.dependency 'UnrarKit', '~> 2.8'

  s.frameworks     = 'PDFKit', 'CoreGraphics', 'UIKit', 'ImageIO'
  s.source_files   = '**/*.{h,m,mm,swift}'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
