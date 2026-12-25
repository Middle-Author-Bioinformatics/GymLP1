"""Authenticated martial arts workspace. All identities come from the API JWT."""
import json
import os
import secrets
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from urllib.parse import urlparse
import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

db = boto3.resource("dynamodb")
table = db.Table(os.environ["TABLE_NAME"])
s3 = boto3.client("s3")
bucket = os.environ["VIDEO_BUCKET"]
CHANNEL = "https://www.youtube.com/@sleepinglionmartial/videos"
STARTER = {
    "id": "sleeping-lion-forms", "title": "Sleeping Lion: forms practice",
    "description": "A four-week coach-guided study of traditional forms. Public references by Sleeping Lion Martial Arts; coaching and journaling are provided by Iron Lion.",
    "owner": "system", "weeks": 4,
    "lessons": [
        {"id":"sl1","week":1,"title":"Lion Meets Dragon: observation","video":"PG0yJ4BfHM8","minutes":20,"notes":"Watch the form, identify transitions and discuss stance and balance with your coach."},
        {"id":"sl2","week":2,"title":"Bai Sai Dai / Bal Sae","video":"qH3eAVD1ePs","minutes":20,"notes":"Study the historical context and note movement patterns. Ask your coach to demonstrate suitable sections."},
        {"id":"sl3","week":3,"title":"Form review and feedback","video":"PG0yJ4BfHM8","minutes":20,"notes":"Revisit the form. Practice only coach-approved movements and send a short clip for review."},
        {"id":"sl4","week":4,"title":"Consolidation and reflection","video":"qH3eAVD1ePs","minutes":20,"notes":"Review both references, record progress, and set the next training goal with your coach."},
    ]
}
class Problem(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message

def now():
    return datetime.now(timezone.utc).isoformat()

def uid():
    return uuid.uuid4().hex

def reply(status, data):
    return {"statusCode":status,"headers":{"Content-Type":"application/json","Cache-Control":"no-store"},
            "body":json.dumps(data, default=lambda v: int(v) if isinstance(v, Decimal) else str(v))}

def get(pk, sk):
    return table.get_item(Key={"PK":pk,"SK":sk}, ConsistentRead=True).get("Item")

def put(pk, sk, **values):
    table.put_item(Item={"PK":pk,"SK":sk,**values})

def rows(pk, prefix):
    condition = Key("PK").eq(pk)
    if prefix: condition = condition & Key("SK").begins_with(prefix)
    out, args = [], {"KeyConditionExpression":condition, "ConsistentRead":True}
    while True:
        result = table.query(**args)
        out.extend({k:v for k,v in item.items() if k not in ("PK","SK")} for item in result["Items"])
        if "LastEvaluatedKey" not in result: return out
        args["ExclusiveStartKey"] = result["LastEvaluatedKey"]

def field(data, key, maxlen=300, optional=False):
    v = data.get(key, "")
    if not isinstance(v,str) or len(v.strip())>maxlen or (not optional and not v.strip()):
        raise Problem(400, "Invalid "+key)
    return v.strip()

def integer(data, key, lo, hi):
    n=data.get(key)
    if type(n) is not int or not lo<=n<=hi: raise Problem(400,"Invalid "+key)
    return n

def identity(event):
    claims=event.get("requestContext",{}).get("authorizer",{}).get("jwt",{}).get("claims",{})
    sub=claims.get("sub")
    if not sub or claims.get("token_use")!="access": raise Problem(401,"Sign in required")
    groups=claims.get("cognito:groups",[])
    if isinstance(groups,str): groups=groups.strip("[]").replace('"',"").replace("'","").replace(","," ").split()
    return sub, "coach" if "trainers" in groups else "client"

def membership(pair, actor):
    record=get("PAIR#"+pair,"MEMBERS")
    if not record or actor not in (record["coach"],record["client"]):
        raise Problem(403,"Conversation not available")
    return record

def course(cid):
    if cid==STARTER["id"]: return STARTER
    item=get("COURSES",cid)
    if not item: raise Problem(404,"Course not found")
    return {k:v for k,v in item.items() if k not in ("PK","SK")}

def lesson_video(value):
    if not value: return ""
    p=urlparse(value)
    if p.scheme=="https" and p.hostname in ("www.youtube.com","youtube.com","youtu.be"):
        from urllib.parse import parse_qs
        value=p.path.strip("/") if p.hostname=="youtu.be" else parse_qs(p.query).get("v",[""])[0]
    import re
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}",value): raise Problem(400,"Enter a YouTube video URL or ID")
    return value

def dispatch(actor, role, method, path, data):
    user="USER#"+actor
    if path=="/me":
        if method=="GET":
            profile=get(user,"PROFILE") or {}
            return {"id":actor,"role":role,"name":profile.get("name",""),"pairs":rows(user,"PAIR#")}
        if method=="POST":
            name=field(data,"name",80)
            put(user,"PROFILE",name=name)
            return {"name":name}
    if path=="/courses":
        if method=="GET": return [STARTER]+rows("COURSES","")
        if method=="POST" and role=="coach":
            title=field(data,"title",100); description=field(data,"description",1000)
            raw=data.get("lessons")
            if not isinstance(raw,list) or not 1<=len(raw)<=24 or not all(isinstance(x,dict) for x in raw): raise Problem(400,"Add 1–24 lessons")
            lessons=[{"id":uid(),"title":field(x,"title",100),"week":integer(x,"week",1,52),
                      "minutes":integer(x,"minutes",1,180),"video":lesson_video(field(x,"video",300,True)),
                      "notes":field(x,"notes",1500,True)} for x in raw]
            c={"id":uid(),"title":title,"description":description,"owner":actor,
               "weeks":max(x["week"] for x in lessons),"lessons":sorted(lessons,key=lambda x:x["week"])}
            put("COURSES",c["id"],**c)
            return c
    if path=="/enrollments":
        if method=="GET": return rows(user,"ENROLL#")
        if method=="POST":
            cid=field(data,"courseId",64); course(cid)
            if not get(user,"ENROLL#"+cid): put(user,"ENROLL#"+cid,courseId=cid,joinedAt=now())
            return {"courseId":cid}
    if path=="/unenroll" and method=="POST":
        cid=field(data,"courseId",64)
        table.delete_item(Key={"PK":user,"SK":"ENROLL#"+cid})
        return {"courseId":cid}
    if path=="/workouts":
        if method=="GET": return rows(user,"WORKOUT#")
        if method=="POST":
            name=field(data,"title",100); duration=integer(data,"minutes",1,600)
            note=field(data,"notes",1500,True); effort=integer(data,"effort",1,10)
            rounds=integer(data,"rounds",0,100) if "rounds" in data else 0
            cid=field(data,"courseId",64,True); lid=field(data,"lessonId",64,True)
            if cid:
                c=course(cid)
                if not get(user,"ENROLL#"+cid) or lid not in [x["id"] for x in c["lessons"]]: raise Problem(400,"Enroll in the course first")
            pair=field(data,"pairId",64,True)
            if pair: membership(pair,actor)
            row={"id":uid(),"title":name,"minutes":duration,"effort":effort,"rounds":rounds,"notes":note,"courseId":cid,"lessonId":lid,"at":now(),"author":actor}
            put(user,"WORKOUT#"+row["at"]+"#"+row["id"],**row)
            if pair: put("PAIR#"+pair,"WORKOUT#"+row["at"]+"#"+row["id"],**row)
            return row
    if path=="/invites" and method=="POST" and role=="coach":
        name=(get(user,"PROFILE") or {}).get("name","Coach")
        code=secrets.token_urlsafe(18)
        from time import time
        put("INVITE",code,coach=actor,coachName=name,expires=int(time())+86400)
        return {"code":code}
    if path=="/connect" and method=="POST" and role=="client":
        from time import time
        from boto3.dynamodb.types import TypeSerializer
        code=field(data,"code",120); invite=get("INVITE",code)
        if not invite or invite["expires"]<int(time()): raise Problem(400,"Invalid or expired invitation")
        coach=invite["coach"]; name=(get(user,"PROFILE") or {}).get("name","Client")
        if coach==actor: raise Problem(400,"Cannot connect to yourself")
        # Stable relationship key avoids duplicate pair creation.
        import hashlib
        pair=hashlib.sha256((coach+":"+actor).encode()).hexdigest()
        ser=TypeSerializer()
        def av(d): return {k:ser.serialize(v) for k,v in d.items()}
        def entry(pk,sk,**v): return {"Put":{"TableName":table.name,"Item":av({"PK":pk,"SK":sk,**v})}}
        items=[{"Delete":{"TableName":table.name,"Key":av({"PK":"INVITE","SK":code}),
                           "ConditionExpression":"attribute_exists(PK) AND expires >= :now","ExpressionAttributeValues":av({":now":int(time())})}},
               entry("PAIR#"+pair,"MEMBERS",coach=coach,client=actor),
               entry(user,"PAIR#"+pair,id=pair,other=coach,name=invite["coachName"]),
               entry("USER#"+coach,"PAIR#"+pair,id=pair,other=actor,name=name)]
        try: boto3.client("dynamodb").transact_write_items(TransactItems=items)
        except ClientError as e:
            if e.response["Error"]["Code"]=="TransactionCanceledException": raise Problem(409,"Invitation already used or expired")
            raise
        return {"id":pair}
    parts=path.strip("/").split("/")
    if len(parts)==3 and parts[0]=="pairs":
        _,pair,section=parts; members=membership(pair,actor); pk="PAIR#"+pair
        if section=="messages":
            if method=="GET": return rows(pk,"MSG#")
            if method=="POST":
                row={"id":uid(),"author":actor,"text":field(data,"text",4000),"at":now()}
                put(pk,"MSG#"+row["at"]+"#"+row["id"],**row); return row
        if section=="plans":
            if method=="GET": return rows(pk,"PLAN#")
            if method=="POST" and actor==members["coach"]:
                date=field(data,"date",10)
                try: datetime.strptime(date,"%Y-%m-%d")
                except ValueError: raise Problem(400,"Use a valid date")
                time=field(data,"time",5,True); zone=field(data,"zone",80,True)
                if time:
                    try: datetime.strptime(time,"%H:%M")
                    except ValueError: raise Problem(400,"Use a valid time")
                    if not zone: raise Problem(400,"Specify the time zone")
                row={"id":uid(),"title":field(data,"title",100),"date":date,"time":time,"zone":zone,"status":"scheduled","minutes":integer(data,"minutes",1,180),"notes":field(data,"notes",1500,True),"video":lesson_video(field(data,"video",300,True))}
                put(pk,"PLAN#"+date+"#"+row["id"],**row); return row
        if section=="plan-status" and method=="POST":
            plan_id=field(data,"id",64); date=field(data,"date",10); status=field(data,"status",20)
            sk="PLAN#"+date+"#"+plan_id
            plan=get(pk,sk)
            if not plan: raise Problem(404,"Lesson not found")
            allowed=("cancelled",) if actor==members["coach"] else ("confirmed","declined")
            if status not in allowed or plan.get("status")=="cancelled": raise Problem(403,"Action not available")
            try:
                table.update_item(Key={"PK":pk,"SK":sk},UpdateExpression="SET #s=:s",ConditionExpression="attribute_exists(PK) AND #s <> :cancelled",ExpressionAttributeNames={"#s":"status"},ExpressionAttributeValues={":s":status,":cancelled":"cancelled"})
            except ClientError as e:
                if e.response["Error"]["Code"]=="ConditionalCheckFailedException": raise Problem(409,"Lesson has changed; refresh and try again")
                raise
            return {"id":plan_id,"status":status}
        if section=="workouts" and method=="GET": return rows(pk,"WORKOUT#")
        if section=="videos" and method=="GET": return [v for v in rows(pk,"VIDEO#") if v["status"]!="uploading"]
        if section=="upload" and method=="POST":
            mime=field(data,"mime",50); size=integer(data,"size",1,100*1024*1024)
            if mime not in ("video/mp4","video/webm","video/quicktime"): raise Problem(415,"Use MP4, WebM or MOV")
            vid=uid(); key="private/"+pair+"/"+vid
            put(pk,"VIDEO#"+vid,id=vid,key=key,author=actor,title=field(data,"title",100),status="uploading",mime=mime,size=size,at=now())
            upload=s3.generate_presigned_post(bucket,key,Fields={"Content-Type":mime},Conditions=[{"Content-Type":mime},["content-length-range",1,size]],ExpiresIn=600)
            return {"id":vid,**upload}
        if section in ("confirm","play","review") and method=="POST":
            vid=field(data,"id",64); record=get(pk,"VIDEO#"+vid)
            if not record: raise Problem(404,"Video not found")
            if section=="confirm" and actor==record["author"] and record["status"]=="uploading":
                try: head=s3.head_object(Bucket=bucket,Key=record["key"])
                except ClientError: raise Problem(400,"Upload not found")
                if head["ContentLength"]!=record["size"] or head["ContentType"]!=record["mime"]: raise Problem(400,"Upload does not match")
                table.update_item(Key={"PK":pk,"SK":"VIDEO#"+vid},UpdateExpression="SET #s=:s",ExpressionAttributeNames={"#s":"status"},ExpressionAttributeValues={":s":"pending"})
                return {"id":vid}
            if section=="play" and record["status"]!="uploading":
                return {"url":s3.generate_presigned_url("get_object",Params={"Bucket":bucket,"Key":record["key"]},ExpiresIn=600)}
            if section=="review" and actor==members["coach"] and record["status"]!="uploading" and record["author"]!=actor:
                table.update_item(Key={"PK":pk,"SK":"VIDEO#"+vid},UpdateExpression="SET #s=:s, review=:r",ExpressionAttributeNames={"#s":"status"},ExpressionAttributeValues={":s":"reviewed",":r":field(data,"review",1500)})
                return {"id":vid}
    raise Problem(403,"Action not available")

def handler(event, context):
    try:
        method = event.get("requestContext", {}).get("http", {}).get("method")
        # Browser preflight carries no token. API Gateway adds the configured CORS headers.
        if method == "OPTIONS":
            return {"statusCode": 204, "body": ""}
        actor,role=identity(event)
        path=event["requestContext"]["http"]["path"]
        # HTTP API v2 rawPath omits the stage on custom domains.
        path=event.get("rawPath",path)
        if path.startswith("/prod/"): path=path[5:]
        raw=event.get("body") or "{}"
        if len(raw)>100000: raise Problem(413,"Request too large")
        data=json.loads(raw)
        if not isinstance(data,dict): raise Problem(400,"Invalid body")
        return reply(200,dispatch(actor,role,method,path,data))
    except Problem as e: return reply(e.status,{"message":e.message})
    except (ValueError,TypeError): return reply(400,{"message":"Invalid request"})
    except Exception as e:
        print(type(e).__name__)  # Do not log messages, video links or identity.
        return reply(500,{"message":"Request failed. Please retry."})
