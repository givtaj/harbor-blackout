import CoreImage
import Foundation

guard let image = CIImage(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])),
      let detector = CIDetector(ofType: CIDetectorTypeQRCode, context: CIContext(),
                                options: [CIDetectorAccuracy: CIDetectorAccuracyHigh]),
      let code = detector.features(in: image).first as? CIQRCodeFeature,
      let link = code.messageString else { exit(1) }
print(link)
