/** A Hiker as the caller sees it: whether it is linked to an account, and whether that account is theirs, never whose. */
export type Hiker = {
  id: string
  name: string
  occasional: boolean
  hikeCount: number
  linked: boolean
  mine: boolean
}
