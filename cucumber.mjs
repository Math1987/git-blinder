export default {
  default: {
    paths: ['features/**/*.feature'],
    import: [
      'features/step_definitions/common.ts',
      'features/step_definitions/cli.ts',
    ],
    format: ['summary', 'progress-bar'],
  },
};
