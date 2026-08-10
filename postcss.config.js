export default {
  plugins: [
    // Tailwind v4 — solo para los gráficos de Evil Charts. El resto de la app
    // sigue con CSS modules y el CSS ya compilado de @umami/react-zen.
    '@tailwindcss/postcss',
    'postcss-flexbugs-fixes',
    [
      'postcss-preset-env',
      {
        autoprefixer: {
          flexbox: 'no-2009',
        },
        stage: 3,
        features: {
          'custom-properties': false,
        },
      },
    ],
  ],
};
