// Tesseract.js worker-script/utils/setImage contract. The scanner already
// applies orientation during decode and only submits upright 1-bit BMPs.
module.exports = (core, api, image) => {
  core.FS.writeFile('/input', image)
  if (api.SetImageFile(1, 0) === 1) throw Error('Could not read disc bitmap')
}
