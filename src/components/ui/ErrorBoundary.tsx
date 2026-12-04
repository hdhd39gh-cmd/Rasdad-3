import { Component, type ReactNode } from 'react';

/** التقاط أخطاء العرض غير المتوقعة وعرض رسالة عربية بدل صفحة بيضاء */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.warn('[render-error]', error.name, error.message.slice(0, 160)); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto my-16 max-w-lg rounded-2xl bg-white p-8 text-center shadow ring-1 ring-rose-200">
        <h2 className="text-lg font-bold text-rose-800">حدث خطأ أثناء عرض الصفحة</h2>
        <p className="mt-2 text-sm text-stone-600">حاولي تحديث الصفحة. إن تكرر الخطأ تواصلي مع مديرة المنصة.</p>
        <button type="button" className="mt-4 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white" onClick={() => window.location.reload()}>تحديث الصفحة</button>
      </div>
    );
  }
}
