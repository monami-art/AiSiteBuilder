import {Request, Response,NextFunction} from 'express';
import { auth } from '../lib/auth.js';
import { fromNodeHeaders } from 'better-auth/node';
export const protect = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers)
        });

        // 1. Check if session exists
        if (!session?.user) {
            console.log("Auth Failed: No session found");
            return res.status(401).json({ message: 'Unauthorized user' });
        }

        // 2. Attach ID
        req.userId = session.user.id;
        
        console.log("Auth Success for User:", req.userId);

        // 3. Move to the controller
        next(); 

    } catch (error: any) {
        console.error("Middleware Crash:", error);
        // Ensure we send a response so the connection doesn't "Reset"
        if (!res.headersSent) {
            res.status(500).json({ message: "Internal Auth Error" });
        }
    }
}