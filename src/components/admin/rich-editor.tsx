'use client';

import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { useEffect, useCallback, useState } from 'react';
import { VideoNode, SourceNode } from './rich-editor-extensions';
import {
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Code,
  Link as LinkIcon,
  Undo,
  Redo,
  Minus,
  Paperclip,
} from 'lucide-react';
import { toast } from 'sonner';
import { usePrompt } from '@/components/ui/confirm-dialog';
import { cn } from '@/lib/utils';
import { EditorMediaDialog, type EditorMediaInsertItem } from './editor-media-dialog';

interface Props {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  /** 粘贴/选择媒体后调用：上传 → 返回 URL。实际使用后台配置的存储 driver。 */
  uploadImage?: (file: File) => Promise<string>;
}

type MediaKind = 'image' | 'video' | 'file';

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif|heic|svg)(\?.*)?$/i;
const VIDEO_EXT_RE = /\.(mp4|webm|m3u8)(\?.*)?$/i;
const URL_RE = /https?:\/\/[^\s<>'"]+/gi;

function detectMediaKind(urlOrType: string): MediaKind {
  if (urlOrType.startsWith('image/') || IMAGE_EXT_RE.test(urlOrType)) return 'image';
  if (urlOrType.startsWith('video/') || VIDEO_EXT_RE.test(urlOrType)) return 'video';
  return 'file';
}

function extractUrls(text: string | null | undefined): string[] {
  if (!text) return [];
  return Array.from(
    new Set((text.match(URL_RE) ?? []).map((u) => u.replace(/[),.;。；，]+$/, ''))),
  );
}

function extractMediaUrlsFromHtml(html: string | null | undefined): string[] {
  if (!html || typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const urls: string[] = [];
  doc.querySelectorAll('img[src],video[src],video source[src],source[src]').forEach((el) => {
    const src = el.getAttribute('src')?.trim();
    if (src && /^https?:\/\//i.test(src)) urls.push(src);
  });
  return Array.from(new Set(urls));
}

/**
 * Keep the useful structure from pasted pages while removing executable or
 * browser-only nodes. TipTap will do the final schema conversion.
 */
function sanitizePastedHtml(html: string): {
  html: string;
  transientSources: string[];
  hasMedia: boolean;
} {
  if (typeof DOMParser === 'undefined') return { html, transientSources: [], hasMedia: false };
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc
    .querySelectorAll('script,style,meta,link,iframe,object,embed,form')
    .forEach((node) => node.remove());
  const transientSources: string[] = [];
  const mediaNodes = doc.querySelectorAll('img,video,source');
  mediaNodes.forEach((node) => {
    Array.from(node.attributes).forEach((attribute) => {
      if (attribute.name.toLowerCase().startsWith('on')) node.removeAttribute(attribute.name);
    });
    const src = node.getAttribute('src')?.trim();
    if (!src) return;
    if (/^(data:|blob:)/i.test(src)) {
      transientSources.push(src);
      node.remove();
    } else if (!/^https?:\/\//i.test(src)) {
      // Relative URLs refer to the source page and are not meaningful here.
      node.remove();
    }
  });
  return {
    html: doc.body.innerHTML,
    transientSources: Array.from(new Set(transientSources)),
    hasMedia: mediaNodes.length > 0,
  };
}

async function sourceToFile(source: string, index: number): Promise<File | null> {
  try {
    const response = await fetch(source);
    if (!response.ok) return null;
    const blob = await response.blob();
    const extension = blob.type.split('/')[1]?.split(';')[0] || 'png';
    return new File([blob], `pasted-image-${index + 1}.${extension}`, {
      type: blob.type || 'image/png',
    });
  } catch {
    return null;
  }
}

function insertMediaUrl(editor: Editor, url: string, label?: string, forcedKind?: MediaKind) {
  const kind = forcedKind ?? detectMediaKind(url);
  if (kind === 'image') {
    editor
      .chain()
      .focus()
      .setImage({ src: url, alt: label ?? '' })
      .run();
    return;
  }
  if (kind === 'video') {
    editor
      .chain()
      .focus()
      .insertContent({ type: 'video', attrs: { src: url, playsinline: '' } })
      .run();
    return;
  }
  editor
    .chain()
    .focus()
    .insertContent({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: label || url,
          marks: [{ type: 'link', attrs: { href: url } }],
        },
      ],
    })
    .run();
}

export function RichEditor({
  value,
  onChange,
  placeholder = '在此撰写文章… 粘贴图片/视频/文件可自动上传，粘贴图片或视频 URL 可直接插入',
  className,
  uploadImage,
}: Props) {
  const [mediaDialogOpen, setMediaDialogOpen] = useState(false);
  const prompt = usePrompt();
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        codeBlock: { HTMLAttributes: { class: 'rounded-md bg-foreground/5 p-3' } },
      }),
      Image.configure({ allowBase64: false, HTMLAttributes: { class: 'rounded-xl' } }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        protocols: ['http', 'https', 'mailto', 'tel'],
        HTMLAttributes: { class: 'text-primary underline-offset-2' },
      }),
      VideoNode,
      SourceNode,
      Placeholder.configure({ placeholder }),
    ],
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          'prose prose-sm max-w-none px-4 py-3 min-h-[420px] focus:outline-none dark:prose-invert prose-headings:font-display prose-a:text-primary prose-img:rounded-xl prose-pre:rounded-xl prose-pre:bg-foreground/5',
      },
      handlePaste(_view, event) {
        if (!editor) return false;

        // 优先级 1：剪贴板里有 file 二进制（截图、QQ/微信/资源管理器/macOS 复制图片等）
        // → 必须走上传，否则只会拿到没法持久化的 blob: URL 或源站 URL
        const items = event.clipboardData?.items;
        const files: File[] = [];
        if (items) {
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (it.kind === 'file') {
              const f = it.getAsFile();
              if (f) files.push(f);
            }
          }
        }
        // 兜底：某些浏览器只在 clipboardData.files 里给（不在 items 里）
        if (!files.length && event.clipboardData?.files?.length) {
          for (const f of Array.from(event.clipboardData.files)) files.push(f);
        }
        if (files.length) {
          if (!uploadImage) {
            toast.error('未配置上传函数，无法粘贴文件');
            return false;
          }
          event.preventDefault();
          void insertFiles(files);
          return true;
        }

        // 优先级 2：保留网页复制的文字、基础排版和外链媒体。旧逻辑只提取 URL，
        // 会把“文字 + 图片”的整段内容丢掉。
        const clipboardHtml = event.clipboardData?.getData('text/html') || '';
        const pasted = clipboardHtml ? sanitizePastedHtml(clipboardHtml) : null;
        if (pasted?.hasMedia) {
          event.preventDefault();
          if (pasted.html.trim()) editor.chain().focus().insertContent(pasted.html).run();

          // Chrome/Safari may expose a copied image only as data/blob URL in HTML.
          // Convert it to a File and use the same R2 upload path as clipboard files.
          if (pasted.transientSources.length) {
            if (!uploadImage) {
              toast.error('未配置上传函数，无法粘贴图片');
            } else {
              void Promise.all(pasted.transientSources.map(sourceToFile)).then((converted) => {
                const files = converted.filter((file): file is File => Boolean(file));
                if (files.length) void insertFiles(files);
                else toast.error('无法读取剪贴板图片');
              });
            }
          } else {
            const mediaCount = extractMediaUrlsFromHtml(pasted.html).length;
            if (mediaCount) toast.success(`已插入 ${mediaCount} 个媒体`);
          }
          return true;
        }

        // 优先级 3：纯文本 URL — 仅当全部都是图片/视频 URL 才接管
        const textUrls = extractUrls(event.clipboardData?.getData('text/plain'));
        const mediaUrls = textUrls.filter((url) => detectMediaKind(url) !== 'file');
        if (mediaUrls.length && mediaUrls.length === textUrls.length) {
          event.preventDefault();
          mediaUrls.forEach((url) => insertMediaUrl(editor, url));
          toast.success(`已插入 ${mediaUrls.length} 个媒体 URL`);
          return true;
        }

        return false;
      },
      handleDrop(_view, event) {
        if (!uploadImage) return false;
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (!files.length) return false;
        event.preventDefault();
        void insertFiles(files);
        return true;
      },
    },
    content: value || '',
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  useEffect(() => {
    if (!editor) return;
    if (value !== editor.getHTML()) editor.commands.setContent(value || '', false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, editor]);

  const insertFiles = useCallback(
    async (files: File[]) => {
      if (!uploadImage || !editor) return;
      for (const file of files) {
        const kind = detectMediaKind(file.type || file.name);
        const tid = toast.loading(`正在上传 ${file.name}…`);
        try {
          const url = await uploadImage(file);
          insertMediaUrl(editor, url, file.name, kind);
          toast.success(
            kind === 'image' ? '图片已插入' : kind === 'video' ? '视频已插入' : '文件链接已插入',
            {
              id: tid,
            },
          );
        } catch (e) {
          toast.error(e instanceof Error ? e.message : '上传失败', { id: tid });
        }
      }
    },
    [editor, uploadImage],
  );

  function insertMediaItems(items: EditorMediaInsertItem[]) {
    if (!editor || !items.length) return;
    items.forEach((item) => insertMediaUrl(editor, item.url, item.label, item.kind));
    toast.success(`已插入 ${items.length} 个媒体`);
  }

  async function setLink() {
    if (!editor) return;
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = await prompt({
      title: '设置链接',
      description: '填入完整 URL；留空提交可取消当前选区的链接。',
      placeholder: 'https://example.com',
      defaultValue: prev || 'https://',
      inputType: 'url',
      confirmText: '应用链接',
    });
    if (url === null) return;
    if (url.trim() === '') {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
  }

  if (!editor) return null;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft',
        className,
      )}
    >
      <Toolbar editor={editor} onOpenMedia={() => setMediaDialogOpen(true)} onSetLink={setLink} />
      <EditorContent editor={editor} />
      <EditorMediaDialog
        open={mediaDialogOpen}
        onClose={() => setMediaDialogOpen(false)}
        onInsert={insertMediaItems}
        uploadFile={uploadImage}
      />
    </div>
  );
}

function Toolbar({
  editor,
  onOpenMedia,
  onSetLink,
}: {
  editor: Editor;
  onOpenMedia: () => void;
  onSetLink: () => void;
}) {
  const Btn = ({
    active,
    disabled,
    onClick,
    title,
    children,
  }: {
    active?: boolean;
    disabled?: boolean;
    onClick: () => void;
    title: string;
    children: React.ReactNode;
  }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'grid h-8 w-8 place-items-center rounded-md text-foreground/65 transition',
        active ? 'bg-primary/15 text-primary' : 'hover:bg-foreground/5',
        disabled && 'opacity-40',
      )}
    >
      {children}
    </button>
  );

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-border/50 bg-muted/30 px-2 py-1.5">
      <Btn
        title="加粗"
        active={editor.isActive('bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" />
      </Btn>
      <Btn
        title="斜体"
        active={editor.isActive('italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" />
      </Btn>
      <Btn
        title="删除线"
        active={editor.isActive('strike')}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="h-4 w-4" />
      </Btn>
      <span className="mx-1 h-5 w-px bg-border/60" />
      <Btn
        title="一级标题"
        active={editor.isActive('heading', { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 className="h-4 w-4" />
      </Btn>
      <Btn
        title="二级标题"
        active={editor.isActive('heading', { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="h-4 w-4" />
      </Btn>
      <Btn
        title="三级标题"
        active={editor.isActive('heading', { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 className="h-4 w-4" />
      </Btn>
      <span className="mx-1 h-5 w-px bg-border/60" />
      <Btn
        title="无序列表"
        active={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List className="h-4 w-4" />
      </Btn>
      <Btn
        title="有序列表"
        active={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-4 w-4" />
      </Btn>
      <Btn
        title="引用"
        active={editor.isActive('blockquote')}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="h-4 w-4" />
      </Btn>
      <Btn
        title="代码块"
        active={editor.isActive('codeBlock')}
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
      >
        <Code className="h-4 w-4" />
      </Btn>
      <Btn title="分隔线" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
        <Minus className="h-4 w-4" />
      </Btn>
      <span className="mx-1 h-5 w-px bg-border/60" />
      <Btn title="文字链接" active={editor.isActive('link')} onClick={onSetLink}>
        <LinkIcon className="h-4 w-4" />
      </Btn>
      <Btn title="插入媒体" onClick={onOpenMedia}>
        <Paperclip className="h-4 w-4" />
      </Btn>
      <span className="mx-1 h-5 w-px bg-border/60" />
      <Btn
        title="撤销"
        disabled={!editor.can().undo()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo className="h-4 w-4" />
      </Btn>
      <Btn
        title="重做"
        disabled={!editor.can().redo()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo className="h-4 w-4" />
      </Btn>
    </div>
  );
}
