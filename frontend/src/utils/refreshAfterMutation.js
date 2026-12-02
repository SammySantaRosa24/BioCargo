export async function mutateAndRefresh(mutation, refresh) {
  const result = await mutation()
  await refresh()
  return result
}
