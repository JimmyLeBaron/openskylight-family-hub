import { EXT_ID, getCompanionSdk } from './companion/sdk'
import { BargainsPage } from './companion/BargainsPage'
import { GoalsPage } from './companion/GoalsPage'
import { GratitudePage } from './companion/GratitudePage'

getCompanionSdk().register(EXT_ID, {
  pages: {
    goals: GoalsPage,
    gratitude: GratitudePage,
    bargains: BargainsPage
  }
})
