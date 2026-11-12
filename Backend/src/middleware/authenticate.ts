import type { NextFunction, Request, Response } from 'express';
import { AUTH_COOKIE_NAME } from "../lib/cookies.ts";
import { ApiError, ErrorCode } from '../services/error.ts';
import { getUserById, verifyToken } from '../services/authService.ts';

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
    const token = req.cookies[AUTH_COOKIE_NAME];
    if (!token) throw new ApiError(ErrorCode.UNAUTHENTICATED, "Not Authenticated");
    
    let userId: string;
    try{
        userId = verifyToken(token).sub;
        console.log("userId", userId);
    }catch (err) {
        throw new ApiError(ErrorCode.UNAUTHENTICATED, "Session expired. Please log in again.");
    } 

    const user = await getUserById(userId);
    if(!user || !user.isActive) {
        throw new ApiError(ErrorCode.UNAUTHENTICATED, "Session expired. Please log in again.");
    }

    req.user = user;
    next();
};