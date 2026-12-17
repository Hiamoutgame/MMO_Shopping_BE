import { escapeCsvCell, serializeCsv, serializeCsvRow } from './csv';

describe('csv utilities', () => {
  it('neutralizes formula injection prefixes =, +, -, @', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(escapeCsvCell('-1+1')).toBe("'-1+1");
    expect(escapeCsvCell('@SUM(1,2)')).toBe('"\'@SUM(1,2)"');
  });

  it('quotes cells containing commas, quotes, or newlines', () => {
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('serializes rows and full CSV documents with CRLF', () => {
    expect(serializeCsvRow(['id', null, 42])).toBe('id,,42');
    expect(serializeCsv(['id', 'name'], [['1', 'Alice']])).toBe(
      'id,name\r\n1,Alice\r\n',
    );
  });
});
