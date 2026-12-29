# Benjamin Musyoki's portfolio

Live at https://benmusyoki.vercel.app/

A static site with no build step. Open `index.html`, or run `python3 -m http.server` in this folder.

- `index.html` and `style.css`: the page and its design
- `motion.js`: the menu, smooth scrolling and animation. The page stays still for visitors who ask for reduced motion.
- `projects/`: Python and automation work. Each folder holds the code and the `index.html` page that shows it.
- `projects/data-checker/`: the data checker. `checks.js` holds the checks and `page.js` shows the results. Short link: `/data-checker`, set in `vercel.json`.
- `projects/stock-forecast/`: the stock forecast. `forecast.py` does the work and writes `data.js` for the page. Short link: `/stock-forecast`.
- `certificates/`: certificates that open from the page
- `Benjamin-Musyoki-Resume.pdf`: the resume behind the Resume buttons
- `upwork/`: builds the version linked from Upwork, which leaves out contact details because Upwork does not allow them. It is made from the main site on every change, so only edit the main site.

## Third-party files

- [GSAP and ScrollTrigger](https://gsap.com/standard-license) in `vendor/`, under GSAP's standard no-charge licence
- [Lenis](https://github.com/darkroomengineering/lenis) in `vendor/`, MIT licence
- Archivo and JetBrains Mono in `fonts/`, SIL Open Font License
