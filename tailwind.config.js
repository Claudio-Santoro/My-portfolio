// Rigenera tailwind.css dopo aver cambiato le classi nei case study:
//   npx tailwindcss@3 -c tailwind.config.js -o tailwind.css --minify
module.exports = {
  content: ['progetti/*.html', 'en/progetti/*.html'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: { tropical: '#121524', grey: '#63768D' },
      fontFamily: {
        display: ['Archivo', 'sans-serif'],
        sans:    ['Archivo', 'sans-serif'],
      },
    },
  },
};
