# Attribution

## The photograph in `fig-dpdemo`

- **What:** a raccoon's face, in grey: the test image that ships with SciPy as `scipy.misc.face` (`scipy.datasets.face` in newer SciPy).
- **Source:** SciPy (<https://scipy.org>). SciPy's documentation says the image is derived from <https://pixnio.com/fauna-animals/raccoons/raccoon-procyon-lotor> (the docstring of SciPy 1.7.3 names it as `raccoon-procyon-lotor.jpg` from public-domain-image.com).
- **Licence:** public domain. The pixnio.com page marks it "Free to use CC0" and says it "is in public domain, not copyrighted, no rights reserved, free for any use" (checked 2026-11-30).
- **How the figure uses it:** `tools/make_dpdemo_image.py` resizes the photo to half size, crops 192 × 192 pixels around the eyes and nose, splits the crop by a 2-D FFT into a low-frequency part and the rest, and writes both (on the central 128 × 128 and 134 × 134 pixels) to `data/dpdemo-image.js`.
