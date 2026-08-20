import { PageEditor, EMPTY_PAGE } from '../page-editor';

export const metadata = { title: '新建页面' };

export default function NewPagePage() {
  return <PageEditor mode="create" initial={EMPTY_PAGE} />;
}
