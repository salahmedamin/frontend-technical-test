import { createContext, useContext } from 'react'
import { getLoggedUserId } from './getLoggedUserId'

/** Decided by the server, which reads it in the cookies of the request. */
export const LoggedUserContext = createContext(getLoggedUserId())

export const useLoggedUserId = () => useContext(LoggedUserContext)
