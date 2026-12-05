export type Trail = {
  id: string
  name: string
  parkId: string
  parkName: string
  lengthKm: number
  elevationGainM: number | null
}

export type TrailInput = {
  name: string
  parkId: string
  lengthKm: number
  elevationGainM: number | null
}
