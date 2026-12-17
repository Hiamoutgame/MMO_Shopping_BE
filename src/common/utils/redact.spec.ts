import { redactSecrets } from './redact';

describe('redactSecrets', () => {
  it('redacts sensitive keys recursively', () => {
    expect(
      redactSecrets({
        metadata: { ok: true },
        encryptedPayload: 'cipher',
        nested: { signature: 'abc' },
      }),
    ).toEqual({
      metadata: { ok: true },
      encryptedPayload: '[REDACTED]',
      nested: { signature: '[REDACTED]' },
    });
  });

  it('redacts botToken, smtp, apiKey while preserving proofUrl', () => {
    expect(
      redactSecrets({
        botToken: '123:ABC',
        smtp: { host: 'smtp.example.com', pass: 'pw' },
        apiKey: 'key-1',
        proofUrl: 'https://cdn.example.com/proof.png',
      }),
    ).toEqual({
      botToken: '[REDACTED]',
      smtp: '[REDACTED]',
      apiKey: '[REDACTED]',
      proofUrl: 'https://cdn.example.com/proof.png',
    });
  });
});
