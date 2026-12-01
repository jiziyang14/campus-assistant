import { recognizeFile } from '../api/ocr.js'
import type { ClientTool } from '../api/types.js'
import * as db from './db.js'
import type { FileAttachment } from './types.js'

/**
 * 模型按需触发的图片文字识别。
 * 只识别「本轮用户消息」里的图片，输入取自 IndexedDB 中的本地原图，
 * 而不是上传时可能被缩放过的副本，避免密集小字被降采样影响。
 */
export const OCR_TOOL: ClientTool = {
  name: 'ocr_image',
  description:
    '识别本轮用户消息中图片的文字。图片包含密集文字、表格、小字，或你无法看清图片内容时调用；识别的是用户本地的原始图片。不需要参数。',
  input_schema: { type: 'object', properties: {} },
}

const OCR_TIMEOUT = 20_000
const MAX_TEXT_LENGTH = 30_000

export type OcrToolOutput = { content: string; isError: boolean }

const recognizeWithTimeout = (
  apiKey: string,
  file: FileAttachment,
  blob: Blob,
  signal: AbortSignal
): Promise<string> => {
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  signal.addEventListener('abort', onAbort, { once: true })
  const timer = window.setTimeout(() => controller.abort(), OCR_TIMEOUT)
  const source = new File([blob], file.name, { type: file.mimeType || 'image/png' })
  return recognizeFile(apiKey, source, 'rich_layout_recognition', controller.signal)
    .then((result) => result.text)
    .finally(() => {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
    })
}

/**
 * 执行一次 OCR 工具调用。同一轮内重复调用会复用 cache，避免对同一张图重复计费。
 * 单张失败不影响其他图片；全部失败时返回 isError，让模型直接看图继续。
 */
export const executeOcrTool = async (
  apiKey: string,
  files: FileAttachment[],
  signal: AbortSignal,
  cache: Map<string, string>
): Promise<OcrToolOutput> => {
  const images = files.filter((file) => file.isImage)
  if (images.length === 0) {
    return { content: '本轮消息中没有可识别的图片。', isError: true }
  }
  const results = await Promise.allSettled(
    images.map(async (file) => {
      const cached = cache.get(file.id)
      if (cached !== undefined) {
        return cached
      }
      const blob = await db.loadFile(file.id)
      if (!blob) {
        throw new Error('本地没有这张图片的原件')
      }
      const text = await recognizeWithTimeout(apiKey, file, blob, signal)
      if (!text.trim()) {
        throw new Error('没有识别出文字')
      }
      cache.set(file.id, text)
      return text
    })
  )
  if (signal.aborted) {
    return { content: '识别已取消。', isError: true }
  }
  const parts: string[] = []
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      parts.push(`【图片${index + 1}】\n${result.value}`)
    } else {
      const reason = result.reason instanceof Error ? result.reason.message : String(result.reason)
      parts.push(`【图片${index + 1}】识别失败：${reason}`)
    }
  })
  const succeeded = results.some((result) => result.status === 'fulfilled')
  const content = parts.join('\n\n')
  return {
    content: content.length > MAX_TEXT_LENGTH ? content.slice(0, MAX_TEXT_LENGTH) : content,
    isError: !succeeded,
  }
}
