// Lifts the main subjects out of a photo with macOS's own Vision framework (runs on this Mac, nothing is uploaded).
// Usage: swift subject.swift <photo> <output folder>
// Writes subject-all.png (every subject found) and subject-<n>.png (each one alone), all with a transparent background.
import Foundation
import Vision
import CoreImage
import ImageIO

let args = CommandLine.arguments
let input = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args[2])
guard let source = CGImageSourceCreateWithURL(input as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
  print("cannot read the photo"); exit(1)
}
let handler = VNImageRequestHandler(cgImage: image, options: [:])
let request = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([request])
guard let found = request.results?.first else { print("no subject found"); exit(2) }
print("subjects found:", found.allInstances.count)

let context = CIContext()
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
func save(_ instances: IndexSet, _ name: String) throws {
  let buffer = try found.generateMaskedImage(ofInstances: instances, from: handler, croppedToInstancesExtent: false)
  try context.writePNGRepresentation(of: CIImage(cvPixelBuffer: buffer), to: outDir.appendingPathComponent(name), format: .RGBA8, colorSpace: sRGB)
}
try save(found.allInstances, "subject-all.png")
for index in found.allInstances { try save(IndexSet(integer: index), "subject-\(index).png") }
