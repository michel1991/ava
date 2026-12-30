// Server side: a database failure is never an expected error, so it surfaces as INTERNAL with its cause.
export const unwrap = ({ data, error }) => {
  if (error) throw Object.assign(new Error(error.message), { code: 'INTERNAL', cause: error })
  return data
}
