import { describe, expect, it } from 'vitest';
import { buildResultsCsv, escapeCsvCell, safeFilename, toCsv } from '../lib/export';
import { fixtureResult } from './fixtures/case';

describe('CSV helpers', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(escapeCsvCell('simple')).toBe('simple');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('a"b')).toBe('"a""b"');
    expect(escapeCsvCell('a\nb')).toBe('"a\nb"');
    expect(toCsv(['a', 'b'], [[1, 'x,y']])).toBe('a,b\r\n1,"x,y"\r\n');
  });

  it('exports KPI units and raw values with English headers', () => {
    const csv = buildResultsCsv(fixtureResult, 'it');
    expect(csv).toContain('section,key,label,value,p10,p50,p90,mean,unit,extra');
    expect(csv).toContain('kpi,irr,IRR,0.0544');
    expect(csv).toContain('fraction');
    expect(csv).toContain('breakeven,overnight_cost_eur_kw');
    expect(csv).toContain('variance_by_tag,A,Tag A,0.62');
  });

  it('sanitises chart filenames', () => {
    expect(safeFilename('Distribuzione LCOE — casi', 'png')).toBe('distribuzione-lcoe-casi.png');
    expect(safeFilename('***', 'csv')).toBe('grafico.csv');
  });
});
