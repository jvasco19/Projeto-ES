import * as service from './auth.service.js'
import { clearSessionCookie, setSessionCookie } from '../../utils/sessionCookie.js'

export async function register(req, res) {
    const {user, token} = await service.register(req.body);
    setSessionCookie(req, res, token);
    res.status(201).json({user})
}

export async function login(req, res) {
    const {user, token} = await service.login(req.body);
    setSessionCookie(req, res, token);
    res.json({user});
}

export function logout(req, res) {
    clearSessionCookie(req, res);
    res.status(204).end();
}

export async function me(req, res){
    // req.user colocado por requireAuth
    const result = await service.me(req.user.id);
    res.json(result);
}
