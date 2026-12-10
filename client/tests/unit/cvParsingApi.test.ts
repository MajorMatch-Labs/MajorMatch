import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiService } from '@/services/api';

afterEach(() => vi.unstubAllGlobals());

describe('CV API evidence boundary', () => {
  const file = new File(['%PDF synthetic fixture'], 'synthetic.pdf', { type: 'application/pdf' });

  it('keeps missing GPA and OCR warnings without supplying sample data', async () => {
    const profile = { is_valid_profile: true, document_type: 'cv', courses: [], detected_skills: ['Python'],
      cumulative_gpa: null, extraction_method: 'ocr', warnings: ['Check the scanned text'] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'success', profile_data: profile }) }));
    const result = await ApiService.parseTranscript(file, 'SYNTHETIC-TEST');
    expect(result.profile?.cumulative_gpa).toBeNull();
    expect(result.profile?.detected_skills).toEqual(['Python']);
    expect(result.profile?.warnings).toEqual(['Check the scanned text']);
  });

  it('surfaces the parser error message instead of returning a profile', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 422,
      json: async () => ({ detail: { code: 'NO_READABLE_TEXT', message: 'Please upload a clearer PDF' } }) }));
    await expect(ApiService.parseTranscript(file)).rejects.toThrow('Please upload a clearer PDF');
  });

  it('rejects invalid success payloads', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'success', profile_data: { is_valid_profile: false } }) }));
    await expect(ApiService.parseTranscript(file)).rejects.toThrow('Chưa có dữ liệu trích xuất hợp lệ');
  });

  it('propagates connection failures without fail-to-mock success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(ApiService.parseTranscript(file)).rejects.toThrow('Failed to fetch');
  });
});
