# LinkRise | Render and texture checks

Catch missing frames before encoding a shot and incomplete texture sets before handing off a material. Both commands run locally, read filenames and file sizes only, and leave the source files untouched.

Download **linkrise.mjs** and run it with [Node.js](https://nodejs.org/) 20 or newer. No package installation required. Open a terminal in the download folder and replace the example paths with yours.

## Find frames to render again

~~~sh
node linkrise.mjs frames "./renders" --range 1:120
~~~

For a folder containing just shot_0002.exr and shot_0005.exr, using 1:6 gives

~~~text
FAIL "shot_#.exr" 1:6
  Missing or empty: 1, 3-4, 6
~~~

The final digits before the extension are the frame number. Each prefix and extension is checked separately. Without a range, each sequence starts and ends at its observed bounds, so specify the intended range to catch missing first or last frames. Range limits apply to gaps. Empty files and duplicate numbers anywhere in the folder are still flagged.

## Check material maps

~~~sh
node linkrise.mjs maps "./textures"
node linkrise.mjs maps "./textures" --require color,normal,roughness,metallic,ao --json
~~~

The default checks color, normal and roughness. Try names like oak_BaseColor.png, oak_NormalGL.png and oak_Roughness.png. Use a space, dot, underscore or hyphen between material and map. Optional trailing tiles such as oak_Albedo.1001.png are checked separately for each observed tile. Material names are case-sensitive. Map labels ignore case.

| Required key | Accepted labels |
| --- | --- |
| color | color, basecolor, albedo, diffuse |
| normal | normal, normalgl, normaldx, nrm |
| roughness | roughness, rough |
| metallic | metallic, metalness, metal |
| ao | ao, ambientocclusion |
| height | height, displacement, disp |
| opacity | opacity, alpha |
| emission | emission, emissive |

Multiple files for one slot are flagged for review, including alternative normal conventions.

## Automation and limits

Add --json to either command for a machine-readable report. Exit codes are 0 for passing groups, 1 for findings or no recognized groups, and 2 for usage or filesystem errors.

Scans one directory without following symlinks. Supported extensions are PNG, EXR, JPG, JPEG, TIF, TIFF, TGA, BMP, WebP, HDR and DPX. Unrecognized image names are listed but do not fail a scan with otherwise complete groups. The checks cannot detect entirely absent shots or materials, corrupt nonempty files, or incorrect pixel data.

## Contributing

Run the included tests with **node linkrise.test.mjs**. For naming issues, please include sample filenames and the expected grouping. No client assets needed.

MIT licensed · LinkRise Creative Works
