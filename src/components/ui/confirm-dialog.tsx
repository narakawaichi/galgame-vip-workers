'use client';

/**
 * 全局对话框：替代浏览器原生 `confirm()` / `prompt()`。
 *
 * 用法：
 *   1. 在 client root 挂一次：
 *        <ConfirmDialogProvider>{children}</ConfirmDialogProvider>
 *   2. 任意客户端组件里：
 *        const confirm = useConfirm();
 *        const prompt  = usePrompt();
 *        if (!(await confirm({ title: '删除？', tone: 'danger' }))) return;
 *        const v = await prompt({ title: '输入新名字', defaultValue: '' });
 *
 * 设计要点：
 *   - 两个 hook 共享一个 Provider；带入同一套 Radix Dialog 动画，保证视觉一致
 *   - confirm 返回 Promise<boolean>；prompt 返回 Promise<string | null>（null=取消）
 *   - 同一时刻只允许一个对话框；若已有未关闭的，再次调用会让旧的 resolve(假值)
 *   - 用 Radix Dialog 渲染，自动支持 Esc / 点 backdrop 关闭，统一无障碍
 *   - confirm tone：default / warning / danger；danger 时默认设焦点在「取消」避免误操作
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { AlertTriangle, ShieldQuestion, Trash2, Pencil } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export type ConfirmTone = 'default' | 'warning' | 'danger';

export interface ConfirmOptions {
  /** 对话框标题；纯文本，必填 */
  title: string;
  /** 副标题/正文；支持简单换行，长文本会自动换行 */
  description?: string;
  /** 确认按钮文案，默认按 tone 给出合理默认 */
  confirmText?: string;
  /** 取消按钮文案，默认「取消」 */
  cancelText?: string;
  /** 视觉色调；默认 default */
  tone?: ConfirmTone;
}

/** 一份"等待用户决策"的请求记录，挂在 state 上驱动 Dialog 渲染 */
interface PendingRequest extends Required<Omit<ConfirmOptions, 'description'>> {
  description: string;
  resolve: (v: boolean) => void;
}

/* ============================== Prompt 类型 ============================== */

export interface PromptOptions {
  /** 对话框标题 */
  title: string;
  /** 辅助说明 */
  description?: string;
  /** 输入框 placeholder */
  placeholder?: string;
  /** 输入框默认值 */
  defaultValue?: string;
  /** 确认按钮文案，默认「确定」 */
  confirmText?: string;
  /** 取消按钮文案，默认「取消」 */
  cancelText?: string;
  /** input type，默认 'text'；可用 'password' / 'url' / 'email' 等 */
  inputType?: 'text' | 'password' | 'url' | 'email';
  /** 是否为多行输入框（textarea）；默认 false */
  multiline?: boolean;
  /** 同步校验；返回非空字符串的错误文案会阶住提交；返回 null 表示通过 */
  validate?: (value: string) => string | null;
}

interface PromptPendingRequest extends Required<
  Omit<PromptOptions, 'description' | 'placeholder' | 'defaultValue' | 'validate'>
> {
  description: string;
  placeholder: string;
  defaultValue: string;
  validate: (value: string) => string | null;
  resolve: (v: string | null) => void;
}

const ConfirmDialogContext = createContext<((opts: ConfirmOptions) => Promise<boolean>) | null>(
  null,
);
const PromptDialogContext = createContext<((opts: PromptOptions) => Promise<string | null>) | null>(
  null,
);

/* ───────── Provider ───────── */

export function ConfirmDialogProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<PendingRequest | null>(null);
  const [promptPending, setPromptPending] = useState<PromptPendingRequest | null>(null);
  // 用 ref 保留最新 resolve，避免闭包陷阱
  const pendingRef = useRef<PendingRequest | null>(null);
  pendingRef.current = pending;
  const promptPendingRef = useRef<PromptPendingRequest | null>(null);
  promptPendingRef.current = promptPending;

  const confirm = useCallback((opts: ConfirmOptions): Promise<boolean> => {
    // 旧的还没关就先 resolve(false)，避免 Promise 永远悬挂
    if (pendingRef.current) {
      pendingRef.current.resolve(false);
    }
    const tone: ConfirmTone = opts.tone ?? 'default';
    const defaultConfirmText = tone === 'danger' ? '删除' : tone === 'warning' ? '确认' : '确定';
    return new Promise<boolean>((resolve) => {
      setPending({
        title: opts.title,
        description: opts.description ?? '',
        confirmText: opts.confirmText ?? defaultConfirmText,
        cancelText: opts.cancelText ?? '取消',
        tone,
        resolve,
      });
    });
  }, []);

  const prompt = useCallback((opts: PromptOptions): Promise<string | null> => {
    if (promptPendingRef.current) {
      promptPendingRef.current.resolve(null);
    }
    return new Promise<string | null>((resolve) => {
      setPromptPending({
        title: opts.title,
        description: opts.description ?? '',
        placeholder: opts.placeholder ?? '',
        defaultValue: opts.defaultValue ?? '',
        confirmText: opts.confirmText ?? '确定',
        cancelText: opts.cancelText ?? '取消',
        inputType: opts.inputType ?? 'text',
        multiline: opts.multiline ?? false,
        validate: opts.validate ?? (() => null),
        resolve,
      });
    });
  }, []);

  function settle(value: boolean) {
    if (!pendingRef.current) return;
    pendingRef.current.resolve(value);
    setPending(null);
  }
  function settlePrompt(value: string | null) {
    if (!promptPendingRef.current) return;
    promptPendingRef.current.resolve(value);
    setPromptPending(null);
  }

  return (
    <ConfirmDialogContext.Provider value={confirm}>
      <PromptDialogContext.Provider value={prompt}>
        {children}
        <ConfirmDialogView
          pending={pending}
          onCancel={() => settle(false)}
          onConfirm={() => settle(true)}
        />
        <PromptDialogView
          pending={promptPending}
          onCancel={() => settlePrompt(null)}
          onSubmit={(v) => settlePrompt(v)}
        />
      </PromptDialogContext.Provider>
    </ConfirmDialogContext.Provider>
  );
}

/* ───────── Hook ───────── */

export function useConfirm() {
  const ctx = useContext(ConfirmDialogContext);
  if (!ctx) {
    throw new Error(
      'useConfirm() must be used inside <ConfirmDialogProvider>. 请在客户端 root 挂载 Provider。',
    );
  }
  return ctx;
}

export function usePrompt() {
  const ctx = useContext(PromptDialogContext);
  if (!ctx) {
    throw new Error(
      'usePrompt() must be used inside <ConfirmDialogProvider>. 请在客户端 root 挂载 Provider。',
    );
  }
  return ctx;
}

/* ───────── 渲染 ───────── */

interface ViewProps {
  pending: PendingRequest | null;
  onCancel: () => void;
  onConfirm: () => void;
}

function ConfirmDialogView({ pending, onCancel, onConfirm }: ViewProps) {
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  // 打开时为 danger 默认聚焦 取消；其它聚焦 确认（更符合"按 Enter 即确认"的预期）
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => {
      if (pending.tone === 'danger') cancelBtnRef.current?.focus();
      else confirmBtnRef.current?.focus();
    }, 50);
    return () => clearTimeout(t);
  }, [pending]);

  // 受控 open：true 表示有未决请求
  const open = pending !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ToneIcon tone={pending?.tone ?? 'default'} />
            <span>{pending?.title}</span>
          </DialogTitle>
          {pending?.description && (
            <DialogDescription className="whitespace-pre-wrap pt-1 leading-relaxed">
              {pending.description}
            </DialogDescription>
          )}
        </DialogHeader>

        <DialogFooter className="pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="inline-flex h-9 items-center justify-center rounded-xl border border-border/50 bg-card px-4 text-sm text-foreground/80 transition hover:bg-foreground/5 focus:outline-none focus:ring-2 focus:ring-foreground/15"
          >
            {pending?.cancelText ?? '取消'}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            onClick={onConfirm}
            className={cn(
              'inline-flex h-9 items-center justify-center rounded-xl border px-4 text-sm font-medium transition focus:outline-none focus:ring-2',
              toneButtonClass(pending?.tone ?? 'default'),
            )}
          >
            {pending?.confirmText ?? '确定'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ToneIcon({ tone }: { tone: ConfirmTone }) {
  if (tone === 'danger') {
    return (
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-destructive/15 text-destructive">
        <Trash2 className="h-4 w-4" />
      </span>
    );
  }
  if (tone === 'warning') {
    return (
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300">
        <AlertTriangle className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/15 text-primary">
      <ShieldQuestion className="h-4 w-4" />
    </span>
  );
}

function toneButtonClass(tone: ConfirmTone): string {
  if (tone === 'danger') {
    return 'border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90 focus:ring-destructive/30';
  }
  if (tone === 'warning') {
    return 'border-amber-700 bg-amber-700 text-white hover:bg-amber-800 focus:ring-amber-500/30 dark:border-amber-600 dark:bg-amber-600 dark:hover:bg-amber-700';
  }
  return 'border-primary bg-primary text-primary-foreground hover:bg-primary/90 focus:ring-primary/30';
}

/* ============================== Prompt 视图 ============================== */

interface PromptViewProps {
  pending: PromptPendingRequest | null;
  onCancel: () => void;
  onSubmit: (value: string) => void;
}

function PromptDialogView({ pending, onCancel, onSubmit }: PromptViewProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // 打开时初始化 value，并自动聚焦
  useEffect(() => {
    if (!pending) return;
    setValue(pending.defaultValue);
    setError(null);
    const t = setTimeout(() => {
      if (pending.multiline) {
        textareaRef.current?.focus();
        textareaRef.current?.select();
      } else {
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }, 60);
    return () => clearTimeout(t);
  }, [pending]);

  function handleChange(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setValue(e.target.value);
    if (error) setError(null);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!pending) return;
    const err = pending.validate(value);
    if (err) {
      setError(err);
      return;
    }
    onSubmit(value);
  }

  const open = pending !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent size="sm">
        <form noValidate onSubmit={handleSubmit} className="contents">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/15 text-primary">
                <Pencil className="h-4 w-4" />
              </span>
              <span>{pending?.title}</span>
            </DialogTitle>
            {pending?.description && (
              <DialogDescription className="whitespace-pre-wrap pt-1 leading-relaxed">
                {pending.description}
              </DialogDescription>
            )}
          </DialogHeader>

          <div className="pt-1">
            {pending?.multiline ? (
              <textarea
                ref={textareaRef}
                value={value}
                onChange={handleChange}
                placeholder={pending.placeholder}
                rows={4}
                className="w-full resize-y rounded-xl border border-border/60 bg-card px-3 py-2 text-sm leading-relaxed text-foreground outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
              />
            ) : (
              <input
                ref={inputRef}
                type={pending?.inputType ?? 'text'}
                value={value}
                onChange={handleChange}
                placeholder={pending?.placeholder ?? ''}
                className="h-10 w-full rounded-xl border border-border/60 bg-card px-3 text-sm text-foreground outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
              />
            )}
            {error && <p className="mt-2 text-xs leading-relaxed text-destructive">{error}</p>}
          </div>

          <DialogFooter className="pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-border/50 bg-card px-4 text-sm text-foreground/80 transition hover:bg-foreground/5 focus:outline-none focus:ring-2 focus:ring-foreground/15"
            >
              {pending?.cancelText ?? '取消'}
            </button>
            <button
              type="submit"
              className={cn(
                'inline-flex h-9 items-center justify-center rounded-xl border px-4 text-sm font-medium transition focus:outline-none focus:ring-2',
                'border-primary bg-primary text-primary-foreground hover:bg-primary/90 focus:ring-primary/30',
              )}
            >
              {pending?.confirmText ?? '确定'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
