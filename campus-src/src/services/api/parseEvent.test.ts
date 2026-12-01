import { describe, expect, it } from 'vitest'
import { readMessageEvent } from './parseEvent.js'

describe('readMessageEvent 客户端工具事件', () => {
  it('保留 tool_use 起始块', () => {
    const event = readMessageEvent({
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'tool_use', id: 'toolu_1', name: 'ocr_image', input: {} },
    })
    expect(event?.type).toBe('content_block_start')
    if (event?.type === 'content_block_start') {
      expect(event.content_block.type).toBe('tool_use')
    }
  })

  it('接受工具参数增量', () => {
    const event = readMessageEvent({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'input_json_delta', partial_json: '{"file":1}' },
    })
    expect(event).toEqual({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'input_json_delta', partial_json: '{"file":1}' },
    })
  })
})
