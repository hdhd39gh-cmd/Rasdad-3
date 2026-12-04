import { describe, expect, it } from 'vitest';
import { programProgress, overallCompletion, percent, improvementPct, gainPoints, average, responseScore, impactLevel, impactAnalysis, indicatorsCompletion } from '@/lib/calc';

describe('حساب نسب الإنجاز', () => {
  it('تقدم البرنامج حسب حالة التقرير', () => {
    expect(programProgress(null, false)).toBe(0);
    expect(programProgress(null, true)).toBe(10);
    expect(programProgress('draft', true)).toBe(30);
    expect(programProgress('returned', true)).toBe(50);
    expect(programProgress('submitted', true)).toBe(70);
    expect(programProgress('recommended', true)).toBe(85);
    expect(programProgress('approved', true)).toBe(100);
  });
  it('الإنجاز العام للبرامج المسندة فقط', () => {
    expect(overallCompletion([{ progress: 100, assigned: true }, { progress: 50, assigned: true }, { progress: 0, assigned: false }])).toBe(75);
    expect(overallCompletion([])).toBe(0);
  });
  it('النسبة المئوية آمنة مع القسمة على صفر', () => {
    expect(percent(1, 3)).toBe(33.3);
    expect(percent(5, 0)).toBe(0);
  });
});

describe('حساب الأثر', () => {
  it('نسبة التحسن', () => {
    expect(improvementPct(50, 75)).toBe(50);
    expect(improvementPct(80, 60)).toBe(-25);
    expect(improvementPct(null, 60)).toBeNull();
    expect(improvementPct(0, 0)).toBe(0);
    expect(improvementPct(0, 10)).toBeNull();
  });
  it('فرق النقاط والمتوسط', () => {
    expect(gainPoints(60, 72.5)).toBe(12.5);
    expect(average([4, 5, null, 3])).toBe(4);
    expect(average([])).toBeNull();
  });
  it('درجة الاستجابة من 100', () => {
    expect(responseScore([5, 5, true])).toBe(100);
    expect(responseScore([1, false])).toBe(20);
    expect(responseScore([])).toBeNull();
  });
  it('تصنيف الأثر مبني على البيانات فقط', () => {
    expect(impactLevel({ pre: null, post: null, avgSatisfaction: null, responses: 0, participationRate: null })).toBe('insufficient');
    expect(impactLevel({ pre: 50, post: 70, avgSatisfaction: 4.6, responses: 30, participationRate: 90 })).toBe('high');
    expect(impactLevel({ pre: 60, post: 61, avgSatisfaction: 2.5, responses: 10, participationRate: 30 })).toBe('low');
  });
  it('التحليل الآلي يعطي ملخصًا وتوصيات مرتبطة بالنتيجة', () => {
    const a = impactAnalysis({ pre: 60, post: 61, avgSatisfaction: 3, responses: 2, participationRate: 40, targetCount: 100 });
    expect(a.summary.join(' ')).toContain('60');
    expect(a.recommendations.length).toBeGreaterThan(1);
    const none = impactAnalysis({ pre: null, post: null, avgSatisfaction: null, responses: 0, participationRate: null });
    expect(none.recommendations.join(' ')).toContain('قبلي');
  });
});

describe('اكتمال المؤشرات', () => {
  it('يحسب المكتمل والمتوسط', () => {
    expect(indicatorsCompletion([{ level: 'completed', progress: 100 }, { level: 'in_progress', progress: 50 }])).toEqual({ total: 2, completed: 1, completedPct: 50, avgProgress: 75 });
  });
});
