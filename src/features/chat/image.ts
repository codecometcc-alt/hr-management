import { fitWithin } from "./logic"

/**
 * Makes a photo smaller before upload, which saves storage and loads faster.
 * Returns the original when shrinking would not help. GIFs keep their animation.
 */
export async function shrinkImage(file: File, max = 1600): Promise<Blob> {
  if (file.type === "image/gif") return file
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
    const { width, height } = fitWithin(bitmap.width, bitmap.height, max)
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (!context) return file
    context.fillStyle = "#fff" // JPEG has no transparency
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82))
    return blob && blob.size < file.size ? blob : file
  } catch {
    return file
  }
}