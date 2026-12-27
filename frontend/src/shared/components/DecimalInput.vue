<template>
  <input
    v-bind="$attrs"
    :id="id"
    type="text"
    :inputmode="min !== undefined && min >= 0 ? 'decimal' : 'text'"
    pattern="-?[0-9]*[.,]?[0-9]*"
    autocomplete="off"
    :value="rawString"
    :placeholder="placeholder"
    :disabled="disabled"
    :aria-label="ariaLabel"
    :aria-invalid="errorMessage ? 'true' : ($attrs['aria-invalid'] as boolean | 'true' | 'false' | undefined)"
    :aria-describedby="errorMessage ? errorId : undefined"
    @input="onInput"
    @blur="onBlur"
  />
  <span v-if="errorMessage" :id="errorId" class="decimal-input-error" role="alert">{{
    errorMessage
  }}</span>
</template>

<script lang="ts">
/** Why a typed value was blocked: a non-decimal character, or out of [min,max]. */
export interface DecimalRejection {
  reason: 'invalid' | 'min' | 'max' | 'ambiguous'
  /** For `ambiguous`: message naming both readings of the comma. */
  message?: string
}
</script>

<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount, ref, watch } from 'vue'
import { parseDecimalText } from '@/core/logic/decimal-text'
import { useI18n } from '@/shared/i18n/translate'
import { useDecimalValidity } from '@/shared/composables/useDecimalValidity'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    modelValue: number | null
    min?: number
    max?: number
    placeholder?: string
    id?: string
    disabled?: boolean
    ariaLabel?: string
    allowNull?: boolean
    /**
     * Inside a validity registry an empty field is flagged and emits null
     * instead of 0, so a cleared mandatory value is never stored as 0.
     * A typed 0 is unaffected.
     */
    required?: boolean
    preserveInvalid?: boolean
    /**
     * Mass, fuel quantity and moment fields: a comma followed by exactly three digits
     * ("1,200") is ambiguous (1.2 or 1200), so it is rejected and never stored.
     * Callers state this explicitly; length fields keep accepting "1,234".
     */
    thousandsAmbiguous?: boolean
    /** Field name used in the ambiguity message. */
    ambiguityLabel?: string
  }>(),
  {
    allowNull: false,
    required: false,
    thousandsAmbiguous: false,
    disabled: false,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: number | null): void
  (e: 'reject', detail: DecimalRejection): void
}>()

// Inside a form that provides a validity registry (Fleet wizard/editor) the
// field is strict: text that is not a complete in-range number stays visible,
// is flagged, and is never committed — not as 0, a clamped bound, or the
// previous value. The form blocks save/continue while any field is flagged.
const { t, n } = useI18n()
const shown = (value: number) => n(value, { maximumFractionDigits: 10 })
const registry = useDecimalValidity()
const validityKey = Symbol('decimal-input')
const errorMessage = ref<string | null>(null)
const errorId = `decimal-input-error-${getCurrentInstance()?.uid ?? 0}`
const strict = computed(() => registry !== null)

function setError(message: string | null): void {
  errorMessage.value = message
  registry?.set(validityKey, message !== null)
}

onBeforeUnmount(() => registry?.remove(validityKey))

const isEmptyModel = (v: number | null | undefined): boolean => v === null || v === undefined || !Number.isFinite(v)
function flagMissing(): void {
  if (strict.value && props.required) setError(t('ui.decimal.required'))
}

function ambiguity(raw: string): string | null {
  if (!props.thousandsAmbiguous) return null
  const parsed = parseDecimalText(raw, true)
  if (parsed.status !== 'ambiguous') return null
  return t('ui.decimal.ambiguous', {
    text: raw.trim(),
    label: props.ambiguityLabel ?? t('ui.decimal.thisField'),
    decimal: `${parsed.whole}.${parsed.fraction}`,
    whole: `${parsed.whole}${parsed.fraction}`,
  })
}

function commitFlagged(raw: string): void {
  rawString.value = raw
  if (raw.trim() === '') {
    if (props.required) {
      setError(t('ui.decimal.required'))
      emit('update:modelValue', null)
      return
    }
    setError(null)
    emit('update:modelValue', props.allowNull ? null : 0)
    return
  }
  const ambiguous = ambiguity(raw)
  if (ambiguous) {
    setError(ambiguous)
    emit('reject', { reason: 'ambiguous', message: ambiguous })
    return
  }
  if (!/^-?\d+(?:[.,]\d+)?$/.test(raw.trim())) {
    setError(t('ui.decimal.incomplete'))
    emit('reject', { reason: 'invalid' })
    return
  }
  const parsed = Number(raw.trim().replace(',', '.'))
  if (!Number.isFinite(parsed)) {
    setError(t('ui.decimal.incomplete'))
    emit('reject', { reason: 'invalid' })
  } else if (props.min !== undefined && parsed < props.min) {
    setError(t('ui.decimal.min', { min: shown(props.min) }))
    emit('reject', { reason: 'min' })
  } else if (props.max !== undefined && parsed > props.max) {
    setError(t('ui.decimal.max', { max: shown(props.max) }))
    emit('reject', { reason: 'max' })
  } else {
    setError(null)
    emit('update:modelValue', parsed)
  }
}

// Characters that are NOT part of a plain decimal number. The critical ones are
// "e"/"E"/"+", which a native `type=number` field accepted and `Number()` would
// expand ("1e2" → 100), silently corrupting a safety-critical value with no
// feedback. They are stripped on input and surfaced via the
// `reject` event so a consumer can warn the pilot instead of failing silently.
const NON_DECIMAL = /[^0-9.,-]/g

// Raw string the user is currently typing — preserved verbatim during input
const rawString = ref<string>(isEmptyModel(props.modelValue) ? '' : String(props.modelValue))
// A mandatory field that starts empty (new row) blocks save until entered.
if (isEmptyModel(props.modelValue)) flagMissing()

// When the parent resets modelValue externally (e.g., after form reset), sync rawString
watch(
  () => props.modelValue,
  (newVal) => {
    const parsed = parseRaw(rawString.value)
    // Only reset rawString if external value differs from current parsed value
    // to avoid destroying in-progress typing
    if (isEmptyModel(newVal)) {
      if (rawString.value !== '' && parsed === null) return
      rawString.value = ''
      flagMissing()
    } else if (parsed !== newVal) {
      rawString.value = String(newVal)
      if (strict.value) setError(null)
    }
  },
)

function parseRaw(raw: string): number | null {
  if (raw.trim() === '' || raw === '-' || raw.endsWith('.') || raw.endsWith(',')) return null
  if (ambiguity(raw)) return null
  const normalized = raw.replace(',', '.')
  const n = Number(normalized)
  if (!Number.isFinite(n)) return null
  return n
}

function commitStrict(raw: string): void {
  rawString.value = raw
  const ambiguous = ambiguity(raw)
  if (ambiguous) {
    emit('update:modelValue', null)
    emit('reject', { reason: 'ambiguous', message: ambiguous })
    return
  }
  const parsed = /^-?\d*(?:[.,]\d*)?$/.test(raw) ? parseRaw(raw) : null
  if (parsed === null) {
    emit('update:modelValue', null)
    if (raw.trim() !== '') emit('reject', { reason: 'invalid' })
  } else if (props.min !== undefined && parsed < props.min) {
    emit('update:modelValue', null)
    emit('reject', { reason: 'min' })
  } else if (props.max !== undefined && parsed > props.max) {
    emit('update:modelValue', null)
    emit('reject', { reason: 'max' })
  } else {
    emit('update:modelValue', parsed)
  }
}

function onInput(event: Event): void {
  const input = event.target as HTMLInputElement
  if (strict.value) {
    commitFlagged(input.value)
    return
  }
  if (props.preserveInvalid) {
    commitStrict(input.value)
    return
  }

  // Strip any character that cannot belong to a decimal number ("e", "+",
  // letters, …). Forcing the DOM value back is required because Vue's `:value`
  // binding won't re-render an unchanged model, leaving the rejected glyph on
  // screen otherwise. A stripped character is surfaced via `reject` so the
  // value can never be silently corrupted ("1e2" → 100).
  const sanitised = input.value.replace(NON_DECIMAL, '')
  if (sanitised !== input.value) {
    // Forbidden glyph entered: strip it from the field, flag the rejection, and
    // commit nothing. The stripped remainder is committed on the next valid
    // keystroke or on blur — never silently as a corrupted value.
    input.value = sanitised
    rawString.value = sanitised
    emit('reject', { reason: 'invalid' })
    return
  }
  rawString.value = sanitised

  const raw = sanitised.trim()

  // Empty input
  if (raw === '') {
    emit('update:modelValue', props.allowNull ? null : 0)
    return
  }

  // Intermediate states — user is still typing; do not emit yet
  if (raw === '-' || raw.endsWith('.') || raw.endsWith(',')) {
    return
  }

  const ambiguous = ambiguity(raw)
  if (ambiguous) {
    emit('reject', { reason: 'ambiguous', message: ambiguous })
    return
  }
  const parsed = parseRaw(raw)
  if (parsed === null) return

  // Reject below min (if min >= 0, negative values are rejected)
  if (props.min !== undefined && parsed < props.min) {
    // Do not emit the out-of-range value, but no longer fail silently — tell
    // the consumer so it can show inline feedback.
    emit('reject', { reason: 'min' })
    return
  }

  // Reject above max
  if (props.max !== undefined && parsed > props.max) {
    emit('reject', { reason: 'max' })
    return
  }

  emit('update:modelValue', parsed)
}

function onBlur(): void {
  if (strict.value) {
    commitFlagged(rawString.value)
    return
  }
  if (props.preserveInvalid) {
    commitStrict(rawString.value)
    return
  }
  // On blur, normalize: if the raw string is an intermediate state, emit final value
  const raw = rawString.value.trim()
  if (raw === '' || raw === '-' || raw.endsWith('.') || raw.endsWith(',')) {
    const fallback = props.allowNull ? null : 0
    rawString.value = fallback !== null ? String(fallback) : ''
    emit('update:modelValue', fallback)
    return
  }

  const parsed = parseRaw(raw)
  if (parsed !== null) {
    // Apply min/max clamping on blur
    if (props.min !== undefined && parsed < props.min) {
      rawString.value = String(props.min)
      emit('update:modelValue', props.min)
      return
    }
    if (props.max !== undefined && parsed > props.max) {
      rawString.value = String(props.max)
      emit('update:modelValue', props.max)
      return
    }
    emit('update:modelValue', parsed)
  }
}
</script>

<style scoped>
.decimal-input-error {
  display: block;
  font-size: 0.8125rem;
  color: var(--color-critical, #dc2626);
}
</style>
