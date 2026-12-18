/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/__tests__'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^komipad-native$': '<rootDir>/modules/komipad-native/src/index.ts',
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(css-select|css-what|boolbase|nth-check|domutils|domhandler|domelementtype|dom-serializer|entities|htmlparser2)/)',
  ],
  transform: {
    '^.+\\.[tj]sx?$': [
      'ts-jest',
      {
        tsconfig: {
          allowJs: true,
          module: 'commonjs',
          esModuleInterop: true,
          jsx: 'react-jsx',
          types: ['jest'],
        },
      },
    ],
  },
};
