import os
import unittest
from unittest.mock import patch
os.environ.update(TABLE_NAME="test", VIDEO_BUCKET="test", AWS_DEFAULT_REGION="us-east-1",
                  AWS_ACCESS_KEY_ID="fake", AWS_SECRET_ACCESS_KEY="fake", AWS_EC2_METADATA_DISABLED="true")
import app

class SecurityTests(unittest.TestCase):
    def test_identity_from_verified_claims_only(self):
        with self.assertRaises(app.Problem):
            app.identity({"body":'{"role":"coach","sub":"attacker"}'})
        def event(groups, kind="access"):
            return {"requestContext":{"authorizer":{"jwt":{"claims":{"sub":"abc","token_use":kind,"cognito:groups":groups}}}}}
        self.assertEqual(app.identity(event("[trainers]")),("abc","coach"))
        self.assertEqual(app.identity(event("trainers-other")),("abc","client"))
        with self.assertRaises(app.Problem):
            app.identity(event("trainers","id"))
    def test_unconnected_pair_denied_across_endpoints(self):
        with patch.object(app,"get",return_value={"coach":"a","client":"b"}):
            for endpoint in ("messages","plans","workouts","videos","upload","confirm","play","review","plan-status"):
                with self.subTest(endpoint=endpoint), self.assertRaises(app.Problem) as caught:
                    app.dispatch("intruder","coach","GET","/pairs/p/"+endpoint,{})
                self.assertEqual(caught.exception.status,403)
    def test_client_cannot_publish_or_create_invite(self):
        for path in ("/courses","/invites"):
            with self.assertRaises(app.Problem) as caught:
                app.dispatch("client","client","POST",path,{})
            self.assertEqual(caught.exception.status,403)
    def test_message_author_cannot_be_spoofed(self):
        with patch.object(app,"get",return_value={"coach":"a","client":"b"}), patch.object(app,"put") as put:
            message=app.dispatch("b","client","POST","/pairs/p/messages",{"text":"hello","author":"a"})
            self.assertEqual(message["author"],"b")
            self.assertEqual(put.call_args.kwargs["author"],"b")
    def test_client_cannot_review(self):
        with patch.object(app,"get",side_effect=[{"coach":"a","client":"b"},{"author":"b","status":"pending"}]):
            with self.assertRaises(app.Problem):
                app.dispatch("b","client","POST","/pairs/p/review",{"id":"clip","review":"spoof"})
    def test_youtube_validation(self):
        self.assertEqual(app.lesson_video("https://www.youtube.com/watch?v=PG0yJ4BfHM8"),"PG0yJ4BfHM8")
        with self.assertRaises(app.Problem):
            app.lesson_video("javascript:alert(1)")
    def test_starter_course_references(self):
        self.assertEqual(app.STARTER["weeks"],4)
        self.assertEqual({l["video"] for l in app.STARTER["lessons"]},{"PG0yJ4BfHM8","qH3eAVD1ePs"})

if __name__=="__main__": unittest.main()
