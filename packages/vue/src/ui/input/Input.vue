<template>
  <div
    :class="[
      's-input-wrapper',
      `s-input-wrapper-${size}`,
      {
        's-input-wrapper-disabled': disabled,
        's-input-wrapper-focused': isFocused,
        's-input-wrapper-has-prefix': !!slots.prefix,
        's-input-wrapper-has-suffix': !!slots.suffix || showClear,
        's-input-wrapper-addon': !!slots.addonBefore || !!slots.addonAfter,
      },
    ]"
    @click="focusInput"
  >
    <span v-if="slots.addonBefore" class="s-input-addon s-input-addon-before">
      <slot name="addonBefore" />
    </span>
    <span class="s-input-affix">
      <span v-if="slots.prefix" class="s-input-prefix">
        <slot name="prefix" />
      </span>
      <textarea
        v-if="type === 'textarea'"
        ref="inputRef"
        :class="['s-input', inputClass]"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :maxlength="maxlength"
        @input="handleInput"
        @focus="handleFocus"
        @blur="handleBlur"
        @keydown="handleKeydown"
      />
      <input
        v-else
        ref="inputRef"
        :class="['s-input', inputClass]"
        :type="type"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :maxlength="maxlength"
        @input="handleInput"
        @focus="handleFocus"
        @blur="handleBlur"
        @keydown="handleKeydown"
      />
      <button
        v-if="showClear"
        type="button"
        :class="['s-input-clear', clearClass]"
        :aria-label="clearLabel"
        @click.stop="handleClear"
      >
        <CloseCircleIcon />
      </button>
      <span v-if="slots.suffix" class="s-input-suffix">
        <slot name="suffix" />
      </span>
    </span>
    <span v-if="slots.addonAfter" class="s-input-addon s-input-addon-after">
      <slot name="addonAfter" />
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useComponentSize } from '../useComponentSize';
import { CloseCircleIcon } from '../../components/icon';
import type { InputProps } from './types';
import './styles.less';

const props = withDefaults(defineProps<InputProps>(), {
  modelValue: '',
  type: 'text',
  disabled: false,
  allowClear: false,
  readonly: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
  change: [value: string];
  focus: [event: FocusEvent];
  blur: [event: FocusEvent];
  keydown: [event: KeyboardEvent];
  pressEnter: [event: KeyboardEvent];
  clear: [];
}>();

const slots = defineSlots<{
  prefix?: () => unknown;
  suffix?: () => unknown;
  addonBefore?: () => unknown;
  addonAfter?: () => unknown;
}>();

const inputRef = ref<HTMLInputElement | HTMLTextAreaElement | null>(null);
const isFocused = ref(false);

const size = useComponentSize(() => props.size);

const showClear = computed(
  () => props.allowClear && !props.disabled && !props.readonly && props.modelValue.length > 0
);

/** 读取原生输入值并同步模型与 change 事件。 */
const handleInput = (event: Event) => {
  const target = event.target as HTMLInputElement;
  emit('update:modelValue', target.value);
  emit('change', target.value);
};

/** 标记聚焦状态并上报 focus 事件。 */
const handleFocus = (event: FocusEvent) => {
  isFocused.value = true;
  emit('focus', event);
};

/** 清除聚焦状态并上报 blur 事件。 */
const handleBlur = (event: FocusEvent) => {
  isFocused.value = false;
  emit('blur', event);
};

const handleKeydown = (event: KeyboardEvent) => {
  emit('keydown', event);
  if (event.key === 'Enter' && !event.isComposing) emit('pressEnter', event);
};

/** 清空输入值、发出相关事件并重新聚焦。 */
const handleClear = () => {
  emit('update:modelValue', '');
  emit('change', '');
  emit('clear');
  focusInput();
};

/** 将焦点移动到内部 input 或 textarea。 */
const focusInput = () => {
  inputRef.value?.focus();
};

defineExpose({ focus: focusInput });
</script>
