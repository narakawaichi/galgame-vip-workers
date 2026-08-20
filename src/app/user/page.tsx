import { redirect } from 'next/navigation';

export const metadata = { title: '用户中心' };

export default function UserCenterIndex() {
  redirect('/user/profile');
}
