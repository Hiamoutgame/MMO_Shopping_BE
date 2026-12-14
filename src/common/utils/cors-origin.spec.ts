import { resolveCorsOrigin } from './cors-origin';

describe('resolveCorsOrigin', () => {
  it.each([
    [{}, ['http://localhost:5173', 'http://127.0.0.1:5173']],
    [{ NODE_ENV: 'production' }, false],
    [
      { NODE_ENV: 'production', CORS_ORIGIN: 'https://a.vn, https://b.vn' },
      ['https://a.vn', 'https://b.vn'],
    ],
    [{ CORS_ORIGIN: '*' }, '*'],
  ])('resolves %j', (env, expected) => {
    expect(resolveCorsOrigin(env)).toEqual(expected);
  });
});
