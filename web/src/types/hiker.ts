/** A Hiker as the API lists it: whether it is linked to an account, and whether that account is the signed-in one. */
export type Hiker = { id: string; name: string; occasional: boolean; hikeCount: number; linked: boolean; mine: boolean }
export type HikerInput = { name: string }
