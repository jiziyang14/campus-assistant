import { afterEach, describe, expect, it } from 'vitest'
import { useUploads } from '../attachments.js'
import { prepareDraftMessage, type DraftAttachment } from './drafts.js'

const attachment = (id: string): DraftAttachment => ({
  id,
  file: new File(['x'], 'table.png', { type: 'image/png' }),
  isImage: true,
})

const draft = (id: string) => ({ text: '', attachments: [attachment(id)] })

const uploads = (id: string) => ({ [id]: { status: 'done' as const, serverId: 'file-1' } })

afterEach(() => {
  useUploads.setState({ tasks: {} })
})

describe('prepareDraftMessage', () => {
  it('上传完成后即可发送，不再等待图片 OCR', () => {
    const id = 'a'
    useUploads.setState({ tasks: uploads(id) })
    const message = prepareDraftMessage(draft(id), uploads(id))
    expect(message?.files[0]?.serverId).toBe('file-1')
  })

  it('不再附带发送前识别的文字', () => {
    const id = 'a'
    useUploads.setState({ tasks: uploads(id) })
    const file = prepareDraftMessage(draft(id), uploads(id))?.files[0]
    expect(file).toBeDefined()
    expect(Object.keys(file ?? {})).not.toContain('ocrText')
  })

  it('上传未完成时仍然不能发送', () => {
    const id = 'a'
    expect(prepareDraftMessage(draft(id), {})).toBeNull()
  })
})
