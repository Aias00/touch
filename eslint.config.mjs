import nextVitals from 'eslint-config-next/core-web-vitals';

export default [
  ...nextVitals,
  {
    rules: {
      'react-hooks/error-boundaries': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/static-components': 'off',
    },
  },
  {
    ignores: [
      '.next/**',
      '.open-next/**',
      '.source/**',
      'build/**',
      'coverage/**',
      'next-env.d.ts',
      'node_modules/**',
      'out/**',
      'tools/wxdown-service/.venv/**',
      'tools/wxdown-service/resources/data/**',
      'tools/wxdown-service/resources/logs/**',
    ],
  },
];
