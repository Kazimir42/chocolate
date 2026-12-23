import { redirect } from 'next/navigation';

// The history moved to "Séances passées"
export default function HistoryPage() {
  redirect('/seances');
}
