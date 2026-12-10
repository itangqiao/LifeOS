import { BlockList,isIP } from 'node:net';
const excluded=new BlockList(),global6=new BlockList();
for(const [prefix,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]] as const)excluded.addSubnet(prefix,bits,'ipv4');
global6.addSubnet('2000::',3,'ipv6');
for(const [prefix,bits] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]] as const)excluded.addSubnet(prefix,bits,'ipv6');
/** Conservative candidate filter, not proof that the address is globally routed. */
export function publicIp(value:string):boolean{
 if(value.includes('%'))return false;
 const family=isIP(value);
 return family===4?!excluded.check(value,'ipv4'):family===6&&global6.check(value,'ipv6')&&!excluded.check(value,'ipv6');
}
export function validateTraceTarget(value:string,family:4|6):string{
 if(isIP(value)!==family||!publicIp(value))throw Error('Trace target must be a permitted public IP matching the selected family');
 return value;
}
