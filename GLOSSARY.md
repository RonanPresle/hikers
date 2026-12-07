# Hikers

A catalogue of hiking **Trails** grouped by **Park**, and the **Hikes** that **Hikers** take on them. Anyone who is signed in with access can browse it, and **Editors** maintain it.

## Catalogue

**Catalogue**:
The whole collection of **Parks** and their **Trails** that **Editors** maintain and **Viewers** browse.
_Avoid_: Catalog, directory

**Park**:
A named protected area (for example, a national park) that contains **Trails**. No two Parks can share the same name; names are compared ignoring case, accents and surrounding spaces.
_Avoid_: Area, reserve

**Trail**:
A named hiking route inside exactly one **Park**, with its length and optional elevation gain. A Trail's name is unique within its **Park**.
_Avoid_: Hike, route, path

## Hikes

**Hike**:
One time a group of **Hikers** walked one **Trail** on one date. A Hike may have its own name, for example the event it marked; otherwise it goes by its **Trail**'s name.
_Avoid_: Outing, trip, activity

**Hiker**:
A named person who goes on **Hikes**. A Hiker needs no sign-in, but a signed-in person can claim one Hiker as themselves. **Editors** add, rename and remove Hikers. No two Hikers can share the same name; names are compared ignoring case, accents and surrounding spaces.
_Avoid_: User, member, participant

## Access

**Viewer**:
A signed-in person who may browse **Parks** and **Trails** but not change them.
_Avoid_: Reader, user

**Editor**:
A signed-in person who may create, change and delete **Parks** and **Trails**. An Editor can also browse everything a **Viewer** can.
_Avoid_: Admin, writer

**Session expired**:
The situation where a person's sign-in is no longer valid, so they must sign in again before doing anything.
_Avoid_: Unauthorized, logged out

**No access**:
The situation where a signed-in person is neither a **Viewer** nor an **Editor**, so they can see nothing and can only sign out.
_Avoid_: Forbidden, unauthorized

**Not an Editor**:
The situation where a person tries to change the catalogue without being an **Editor**. They keep whatever access they still have.
_Avoid_: Forbidden, no access
