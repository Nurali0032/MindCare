module.exports = {
  preset: 'jest-expo',
  // Expo copies TS paths into Jest; this project's React paths point to
  // declarations. Tests need the runtime React package instead.
  moduleNameMapper: {
    '^react$': require.resolve('react'),
    '^react/(.*)$': `${require('path').dirname(require.resolve('react/package.json'))}/$1`,
  },
  testMatch: ['**/__tests__/**/*.test.js'],
};
