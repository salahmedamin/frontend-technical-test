import { formatDay, formatListDate, formatShortDate } from '../formatDate'

const now = new Date(2024, 5, 1, 18, 0)
const seconds = (date: Date) => date.getTime() / 1000

describe('formatShortDate', () => {
  it.each([
    ['today', new Date(2024, 5, 1, 14, 45), '14:45', '14:45'],
    ['just after midnight', new Date(2024, 5, 1, 0, 5), '00:05', '00:05'],
    ['yesterday', new Date(2024, 4, 31, 23, 59), 'Hier, 23:59', 'Yesterday, 23:59'],
    ['yesterday, over 24 hours ago', new Date(2024, 4, 31, 0, 1), 'Hier, 00:01', 'Yesterday, 00:01'],
    ['two days ago', new Date(2024, 4, 30, 23, 59), '30 mai', 'May 30'],
    ['this year', new Date(2024, 3, 24), '24 avr.', 'Apr 24'],
    ['before', new Date(2021, 3, 24), '24 avr. 2021', 'Apr 24, 2021'],
  ])('formats %s', (_label, date, french, english) => {
    expect(formatShortDate(seconds(date), 'fr', now)).toBe(french)
    expect(formatShortDate(seconds(date), 'en', now)).toBe(english)
  })

  it('counts calendar days, even a few minutes apart or across a new year', () => {
    const justAfterMidnight = new Date(2024, 0, 1, 0, 1)
    const lastNight = seconds(new Date(2023, 11, 31, 23, 59))
    expect(formatShortDate(lastNight, 'fr', justAfterMidnight)).toBe('Hier, 23:59')
  })
})

describe('formatListDate', () => {
  it.each([
    ['a moment ago', new Date(2024, 5, 1, 17, 59), '17:59', '17:59'],
    ['59 minutes ago', new Date(2024, 5, 1, 17, 1), '17:01', '17:01'],
    ['an hour ago', new Date(2024, 5, 1, 17, 0), 'il y a 1h', '1h'],
    ['earlier today', new Date(2024, 5, 1, 0, 5), 'il y a 17h', '17h'],
    ['later, if the clocks differ', new Date(2024, 5, 1, 18, 2), '18:02', '18:02'],
    ['yesterday', new Date(2024, 4, 31, 23, 59), 'Hier', 'Yesterday'],
    ['two days ago', new Date(2024, 4, 30, 23, 59), '30 mai', 'May 30'],
    ['last year, under a year ago', new Date(2023, 5, 2), '2 juin', 'Jun 2'],
    ['over a year ago', new Date(2023, 4, 31), '31 mai 2023', 'May 31, 2023'],
  ])('formats %s', (_label, date, french, english) => {
    expect(formatListDate(seconds(date), 'fr', now)).toBe(french)
    expect(formatListDate(seconds(date), 'en', now)).toBe(english)
  })
})

describe('formatDay', () => {
  it.each([
    [new Date(2024, 5, 1), 'Aujourd’hui', 'Today'],
    [new Date(2024, 4, 31), 'Hier', 'Yesterday'],
    [new Date(2021, 3, 24), '24 avril 2021', 'April 24, 2021'],
  ])('formats %s', (date, french, english) => {
    expect(formatDay(seconds(date), 'fr', now).replace("'", '’')).toBe(french)
    expect(formatDay(seconds(date), 'en', now)).toBe(english)
  })
})
