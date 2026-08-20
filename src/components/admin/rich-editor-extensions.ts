/**
 * TipTap 自定义扩展集合：
 *
 * - **Video / Source**：保留 `<video>`、`<source>` 标签不被 StarterKit 吞掉。
 *   Steam 抓取的「关于本作」HTML 中通常包含这种结构：
 *   ```html
 *   <video controls autoplay muted loop>
 *     <source src="...vp9.webm" type="video/webm">
 *     <source src="...mp4" type="video/mp4">
 *   </video>
 *   ```
 *   StarterKit 默认无 video Node，这些标签会在 setContent → getHTML 的回路中被丢弃。
 *   该扩展把 video 节点声明为 block，children 为 0 或多个 source，
 *   渲染时强制带 `controls`，方便观看者播放。
 */
import { Node, mergeAttributes } from '@tiptap/core';

/** `<source>` 节点：仅作为 `<video>` 的子节点存在 */
export const SourceNode = Node.create({
  name: 'source',
  // 自定义 group，避免被当作普通 inline 节点插入到段落里
  group: 'videoSource',
  selectable: false,
  draggable: false,
  atom: true,

  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (el) => (el as HTMLElement).getAttribute('src'),
      },
      type: {
        default: null,
        parseHTML: (el) => (el as HTMLElement).getAttribute('type'),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'source' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['source', mergeAttributes(HTMLAttributes)];
  },
});

/** `<video>` 节点：可包含 0~N 个 `<source>` 子节点 */
export const VideoNode = Node.create({
  name: 'video',
  group: 'block',
  content: 'videoSource*',
  selectable: true,
  draggable: true,
  isolating: true,

  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (el) => (el as HTMLElement).getAttribute('src'),
      },
      poster: {
        default: null,
        parseHTML: (el) => (el as HTMLElement).getAttribute('poster'),
      },
      width: {
        default: null,
        parseHTML: (el) => (el as HTMLElement).getAttribute('width'),
      },
      height: {
        default: null,
        parseHTML: (el) => (el as HTMLElement).getAttribute('height'),
      },
      // Steam 抓取的视频通常自带 autoplay / loop / muted；保留这些属性便于回放
      autoplay: {
        default: null,
        parseHTML: (el) => ((el as HTMLElement).hasAttribute('autoplay') ? '' : null),
      },
      loop: {
        default: null,
        parseHTML: (el) => ((el as HTMLElement).hasAttribute('loop') ? '' : null),
      },
      muted: {
        default: null,
        parseHTML: (el) => ((el as HTMLElement).hasAttribute('muted') ? '' : null),
      },
      playsinline: {
        default: null,
        parseHTML: (el) =>
          (el as HTMLElement).hasAttribute('playsinline') ||
          (el as HTMLElement).hasAttribute('webkit-playsinline')
            ? ''
            : null,
      },
    };
  },

  parseHTML() {
    return [{ tag: 'video' }];
  },

  renderHTML({ HTMLAttributes }) {
    // 强制 controls，方便观看者主动播放；class 用于前台样式
    return [
      'video',
      mergeAttributes(HTMLAttributes, {
        controls: 'controls',
        class: 'my-4 w-full rounded-xl bg-black',
        preload: 'metadata',
      }),
      0,
    ];
  },
});
