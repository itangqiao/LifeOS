// Host and isolated transport share the existing account schema and session policy.
// Native host uses a new host-only cookie namespace; users sign in again with the existing account.
export function configuredOrigin(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('WebDeck requires a fixed HTTPS origin');
 return u.origin;
}
export function createAuthOptions({baseURL,secret,database,bootstrap=false,nativeHost=false}){
 const origin=configuredOrigin(baseURL);
 if(nativeHost&&bootstrap)throw Error('native host never provisions accounts');
 if(typeof secret!=='string'||secret.length<32)throw Error('WebDeck auth secret must be at least 32 characters');
 return {
  baseURL:origin,basePath:nativeHost?'/api/webdeck/auth':'/api/auth',secret,database,
  trustedOrigins:[origin],
  emailAndPassword:{enabled:true,disableSignUp:!bootstrap,autoSignIn:false,minPasswordLength:12,maxPasswordLength:128},
  advanced:{database:{generateId:'uuid'},useSecureCookies:true,cookiePrefix:nativeHost?'lifeos-webdeck':'webdeck',ipAddress:{ipAddressHeaders:['x-real-ip']}},
  session:{expiresIn:60*60*24*7,updateAge:60*60*24,cookieCache:{enabled:false}},
  rateLimit:{enabled:true,window:60,max:30,storage:'memory'},
  logger:{disabled:true}
 };
}
