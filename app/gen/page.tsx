import { redirect } from 'next/navigation';

// Retired legacy GEN management feature. Keep old bookmarks working.
export default function RetiredGenPage() {
  redirect('/');
}
