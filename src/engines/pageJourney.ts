import type { InjectionKey, Ref } from 'vue'

export interface PageJourneyFrame {
  time: number
  gather: number
  originX: number
  originY: number
  radius: number
}

interface PageJourney {
  active: Readonly<Ref<boolean>>
  frame: Readonly<PageJourneyFrame>
  start(hero: HTMLElement, button: HTMLElement): boolean
}

export const pageJourneyKey: InjectionKey<PageJourney> = Symbol('pageJourney')
