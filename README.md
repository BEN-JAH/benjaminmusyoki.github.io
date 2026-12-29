# Benjamin Musyoki's portfolio

Live at https://benjaminmusyoki-github-io.vercel.app/

A static site with no build step. Open `index.html`, or run `python3 -m http.server` in this folder.

- `index.html` and `style.css`: the page and its design
- `motion.js`: the menu, smooth scrolling and animation. The page stays still for visitors who ask for reduced motion.
- `projects/`: Python and automation work. Each folder holds the code and the `index.html` page that shows it.
- `certificates/`: certificates that open from the page
- `Benjamin-Musyoki-Resume.pdf`: the resume behind the Resume buttons
- `upwork/`: a copy of the site to link from Upwork, which doesn't allow contact details on linked sites. Don't edit it by hand. After changing the main site, run `python3 upwork-files/make.py` to rebuild it.

## Third-party files

- [GSAP and ScrollTrigger](https://gsap.com/standard-license) in `vendor/`, under GSAP's standard no-charge licence
- [Lenis](https://github.com/darkroomengineering/lenis) in `vendor/`, MIT licence
- Archivo and JetBrains Mono in `fonts/`, SIL Open Font License
