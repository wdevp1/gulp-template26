import gulp from 'gulp';
import browserSync from 'browser-sync';
import gulpSass from 'gulp-sass';
import * as dartSass from 'sass';
import autoPrefixer from 'gulp-autoprefixer';
import cleanCss from 'gulp-clean-css';
import fileInclude from 'gulp-file-include';
import { deleteAsync } from 'del';
import newer from 'gulp-newer';
import sharp from 'sharp';
import webpackStream from 'webpack-stream';
import webpackConfig from './webpack.config.js';
import { Transform } from 'node:stream';
import ttf2woff from 'gulp-ttf2woff';
import ttf2woff2 from 'gulp-ttf2woff2';
import svgstore from 'gulp-svgstore';
import svgmin from 'gulp-svgmin';
import rename from 'gulp-rename';
import plumber from 'gulp-plumber';
import ghPages from 'gh-pages';

const { src, dest, watch, series, parallel } = gulp;
const sass = gulpSass(dartSass);
const server = browserSync.create();

const paths = {
  app: './app',

  html: {
    src: './src/html/*.html',
    watch: './src/html/**/*.html',
    dest: './app/'
  },

  styles: {
    src: './src/styles/style.scss',
    watch: './src/styles/**/*.scss',
    dest: './app/css/'
  },

  scripts: {
    src: './src/js/index.js',
    watch: './src/js/**/*.js',
    dest: './app/js/'
  },

  images: {
    src: ['./src/images/**/*.{jpg,jpeg,png,gif,svg,webp,avif}', '!./src/images/sprites/**/*.svg'],
    watch: './src/images/**/*.{jpg,jpeg,png,gif,svg,webp,avif}',
    dest: './app/images/'
  },

  svg: {
    src: ['./src/images/**/*.svg', '!./src/images/sprites/**/*.svg'],
    dest: './app/images/'
  },

  webp: {
    src: './src/images/**/*.{jpg,jpeg,png}',
    dest: './app/images/'
  },

  avif: {
    src: './src/images/**/*.{jpg,jpeg,png}',
    dest: './app/images/'
  },

  sprites: {
    src: './src/images/sprites/**/*.svg',
    watch: './src/images/sprites/**/*.svg',
    dest: './app/images/'
  },

  fonts: {
    ttf: './src/fonts/**/*.ttf',
    woff: './src/fonts/**/*.{woff,woff2}',
    watch: './src/fonts/**/*.{ttf,woff,woff2}',
    dest: './app/fonts/'
  }
}

export const clear = () => deleteAsync([paths.app]);

export const html = () => {
  return src(paths.html.src)
    .pipe(
      fileInclude({
        prefix: '@',
        basepath: '@file'
      })
    )
    .pipe(dest(paths.html.dest))
    .pipe(server.stream())
}

export const styles = () => {
  return src(paths.styles.src, { sourcemaps: true })
    .pipe(sass().on('error', sass.logError))
    .pipe(
      autoPrefixer({
        cascade: false
      })
    )
    .pipe(cleanCss())
    .pipe(rename('style.min.css'))
    .pipe(dest(paths.styles.dest, { sourcemaps: '.' }))
    .pipe(server.stream())
}

export const scripts = () => {
  return src(paths.scripts.src)
    .pipe(plumber())
    .pipe(webpackStream(webpackConfig))
    .pipe(dest(paths.scripts.dest))
    .pipe(server.stream())
}

const eachFile = (fn) => new Transform({
  objectMode: true,
  transform(file, encoding, done) {
    fn(file).then((result) => done(null, result), done)
  }
})

const optimizeImages = () => eachFile(async (file) => {
  const ext = file.extname.toLowerCase();

  if (ext === '.jpg' || 'ext' === 'jpeg') {
    file.contents = await sharp(file.contents).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  }

  if (ext === '.png') {
    file.contents = await sharp(file.contents).png({ quality: 80, compressionLevel: 9 }).toBuffer();
  }

  return file;
})

export const convertTo = (format, options) => eachFile(async (file) => {
  file.contents = await sharp(file.contents).toFormat(format, options).toBuffer();
  file.extname = `.${format}`;
  return file;
})

export const images = () => {
  return src(paths.images.src, { encoding: false })
    .pipe(newer(paths.images.dest))
    .pipe(optimizeImages())
    .pipe(dest(paths.images.dest))
}

export const svgImages = () => {
  return src(paths.svg.src)
    .pipe(newer(paths.svg.dest))
    .pipe(svgmin())
    .pipe(dest(paths.svg.dest))
}

export const createWebp = () => {
  return src(paths.webp.src, { encoding: false })
    .pipe(newer({ dest: paths.webp.dest, ext: '.webp' }))
    .pipe(convertTo('webp', { quality: 80 }))
    .pipe(dest(paths.webp.dest))
}

export const createAvif = () => {
  return src(paths.avif.src, { encoding: false })
    .pipe(newer({ dest: paths.avif.dest, ext: '.avif' }))
    .pipe(convertTo('avif', { quality: 60 }))
    .pipe(dest(paths.avif.dest))
}

export const sprite = () => {
  return src(paths.sprites.src)
    .pipe(svgmin())
    .pipe(svgstore({
      inlineSvg: true
    }))
    .pipe(rename('sprite.svg'))
    .pipe(dest(paths.sprites.dest))
}

export const fontsWoff = () => {
  return src(paths.fonts.ttf, { encoding: false })
    .pipe(newer({ dest: paths.fonts.dest, ext: '.woff' }))
    .pipe(ttf2woff())
    .pipe(dest(paths.fonts.dest))
}

export const fontsWoff2 = () => {
  return src(paths.fonts.ttf, { encoding: false })
    .pipe(newer({ dest: paths.fonts.dest, ext: '.woff2' }))
    .pipe(ttf2woff2())
    .pipe(dest(paths.fonts.dest))
}

export const fontsCpopy = () => {
  return src(paths.fonts.woff, { encoding: false })
    .pipe(newer({ dest: paths.fonts.dest }))
    .pipe(dest(paths.fonts.dest))
}

const publish = (done) => {
  ghPages.publish(paths.app, {
    nojekyll: true,
    repo: "https://github.com/wdevp1/site1.git",
    src: ['**/*', '!**/*.map']
  }, done)
}

export const reload = (done) => {
  server.reload();
  done();
}

export const serve = () => {
  server.init({
    server: {
      baseDir: paths.app
    },
    notify: false,
    open: true
  })
}

export const img = series(images, createWebp, createAvif, svgImages);
export const fonts = parallel(fontsWoff, fontsWoff2, fontsCpopy)

export const watcher = () => {
  watch(paths.html.watch, html);
  watch(paths.styles.watch, styles);
  watch(paths.scripts.watch, scripts);
  watch(paths.images.watch, series(img, reload));
  watch(paths.sprites.watch, series(sprite, reload));
  watch(paths.fonts.watch, series(fonts, reload));
}

export default series(
  clear,
  parallel(html, styles, scripts, img, sprite, fonts),
  parallel(serve, watcher)
)

export const build = series(
  clear,
  parallel(html, styles, scripts, img, sprite, fonts)
)

export const deploy = series(build, publish)