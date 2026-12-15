# From a phone photo to a garment

Start with **Photograph your first piece**, **Choose from library** or **Add without a photo**. The rear camera is requested for garments. The browser chooses which picker to open. **Add photos** keeps the current entry open so you can continue photographing. Reorder or remove waiting files before saving. A draft and its remaining queue live only in this tab.

## Frame and compare

- A garment can stay on its hanger, bed or floor. Include its edges in the shot. When there are several things in the frame, crop close to the garment before trying a cutout.
- **Rotate** turns the photo a quarter turn. **Crop** has draggable handles and keyboard controls. **Original** shows what came in. Switch back to preview to accept the edits. **Use photo** accepts the framing currently on screen.
- **Reset** clears crop, rotation and cutout. **Keep original framing** skips all three and goes straight to the form. The file still gets resized and encoded.
- **Adjust photo** returns to the source during the current entry. After saving, ATELIER can edit only the processed image. To bring back pixels removed in a saved crop or cutout, select the source again. Your camera roll stays unchanged.

## Remove a background when it helps

**Cutout → Remove background** runs a local model. **Erase by hand** works without the download. **Keep background** discards the mask while preserving the crop. Compare with **Original** and check thin straps, cuffs, hems, laces, holes and spaces between trouser legs. Pale fabric against a pale floor can disappear. A hanger, rug or cast shadow can remain.

1. **Erase** hides background. **Restore** brings back the underlying pixels. A faint guide shows hidden areas during restoration. The guide stays out of the result.
2. Adjust brush size for small edges. Pinch or use **Zoom** for detail, then pan with the hand control. With a keyboard, use the arrow keys, Shift for larger steps and Space to apply a mark.
3. **By color** applies the selected action to a connected area. Start with a narrow color range where fabric and background are similar. A warning blocks a restore reaching every edge or a nearly complete erasure. For ambiguous edges, switch the option off and use the brush.
4. **Undo** reverses individual edits. **Apply cutout** returns to framing. **Fit** trims empty margins. **Undo fit** restores the previous frame. Nothing enters the closet until **Save piece**.

The cutout changes opacity. It never invents fabric, fills a missing section or recolors the garment. When detail is important, keeping the background is often the best result.

## Inspect the colors

The suggester reads a 72 × 72 sample of the framed photograph and ignores transparent areas. It weights the center of an uncut image, discounts colors shared with the border and looks for repeated details near the main color. After a cutout it uses the visible region. It clusters in [Oklab](https://bottosson.github.io/posts/oklab/) and chooses observed pixels. A nearly neutral fabric may receive just one suggestion.

**Pick from photo** offers up to six positions. Touch one to see where it came from or drag the magnifier over a well-lit area. Pick a main color and optionally an accent. Use the color wells or six-digit hex fields to correct uncertainty. Manual choices survive reframing. **Use suggested colors** opts back in. White balance, folds, tiny patterns and mixed light can skew the result. The color labels are useful for finding pieces and never change the saved picture.

**My colors** is a separate, optional flow. A front-camera request, library photo or reference swatch can be used. Only the confirmed swatch and personal styling preferences are saved. See [Color in ATELIER](color.md) for how it influences a look.

## Local processing and storage

- The file limit is 25 MiB. JPEG, PNG and WebP are the most portable options. HEIC, HEIF and AVIF depend on browser decoding. A failed import can be retried, skipped or continued without a photo. The browser must decode the input before scaling, so very large camera originals may still require substantial temporary memory.
- The working image is at most 1,280 pixels on its long edge. The [editor](../src/photo/layer.ts) projects an edited mask back onto the source so it follows later crops and rotations. The brush works on an alpha layer of at most 768 pixels per side. Undo retains up to 20 previous alpha layers within a 10 MiB budget.
- A single-threaded worker runs the compact [U²-Net model](https://github.com/xuebinqin/U-2-Net) at 320 × 320 with ONNX Runtime Web. It looks for visually prominent objects. Multiple garments or a busy scene may confuse it. **Stop** terminates the worker. Model, worker and runtime are served by the same host. The [notices](../public/model-notices.txt) include the source, checksum and license.
- Automatic cutout needs about 19.5 MB on first use. To prepare it in advance choose **Manage closet → Storage & offline → Download cutout**. Check its status before going offline. Updates, browser eviction or **Remove download** can require a fresh download. Manual tools and existing photos keep working.
- [Encoding](../src/storage/photo.ts) uses native WebP at quality 0.87 when available. Otherwise it uses JPEG at 0.89 for opaque photos. For transparency, an optional WebP worker has four seconds before falling back to PNG. Re-encoding can change individual pixel values.
- Only the finished garment photo goes into IndexedDB. Source files, EXIF and GPS fields are excluded. Photos can still reveal private details in the image itself. ZIP exports are unencrypted. Keep them private.

See [validation](validation.md) for mask and swatch examples, performance measurements and limitations.
