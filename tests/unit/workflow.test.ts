import { describe, expect, it } from 'vitest';
import { availableActions, canTransition, isEditable } from '@/lib/workflow';

const perms = {
  owner: new Set(['reports.approve_final', 'reports.review']),
  coordinator: new Set(['reports.review']),
  supervisor: new Set(['reports.supervise']),
  teacher: new Set<string>(),
};

describe('مسار الاعتماد', () => {
  it('الانتقالات المسموحة فقط', () => {
    expect(canTransition('draft', 'submitted')).toBe(true);
    expect(canTransition('draft', 'approved')).toBe(false);
    expect(canTransition('returned', 'submitted')).toBe(true);
    expect(canTransition('approved', 'draft')).toBe(false);
    expect(canTransition('archived', 'approved')).toBe(false);
  });
  it('التعديل في المسودة والمعاد فقط', () => {
    expect(isEditable('draft')).toBe(true);
    expect(isEditable('returned')).toBe(true);
    for (const s of ['submitted', 'under_review', 'recommended', 'approved', 'archived'] as const) expect(isEditable(s)).toBe(false);
  });
  it('المعلمة تعدل وترسل مسودتها فقط ولا تراجع', () => {
    const a = availableActions({ status: 'draft', isAuthor: true, role: 'teacher', perms: perms.teacher });
    expect(a).toEqual(['edit', 'submit']);
    expect(availableActions({ status: 'submitted', isAuthor: true, role: 'teacher', perms: perms.teacher })).toEqual([]);
  });
  it('المعلمة تنزل النسخة الرسمية بعد الاعتماد فقط', () => {
    expect(availableActions({ status: 'recommended', isAuthor: true, role: 'teacher', perms: perms.teacher })).not.toContain('download_official');
    expect(availableActions({ status: 'approved', isAuthor: true, role: 'teacher', perms: perms.teacher })).toContain('download_official');
  });
  it('المنسقة تراجع وتعيد وتوصي ولا تعتمد نهائيًا', () => {
    const a = availableActions({ status: 'submitted', isAuthor: false, role: 'coordinator', perms: perms.coordinator });
    expect(a).toEqual(expect.arrayContaining(['start_review', 'recommend', 'return', 'note']));
    expect(a).not.toContain('approve');
  });
  it('المديرة تعتمد الموصى به وتؤرشف المعتمد', () => {
    expect(availableActions({ status: 'recommended', isAuthor: false, role: 'owner', perms: perms.owner })).toContain('approve');
    expect(availableActions({ status: 'approved', isAuthor: false, role: 'owner', perms: perms.owner })).toContain('archive');
  });
  it('المشرفة تضيف ملاحظات واعتمادًا إشرافيًا فقط', () => {
    const a = availableActions({ status: 'submitted', isAuthor: false, role: 'supervisor', perms: perms.supervisor });
    expect(a).toEqual(['note', 'endorse']);
  });
});
