import type { PayloadRequest } from 'payload'

export const isAdminRequest = (req: PayloadRequest): boolean =>
  req.user?.collection === req.payload.config.admin.user

export const isAdminUser = ({ req }: { req: PayloadRequest }): boolean => isAdminRequest(req)
