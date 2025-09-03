import boto3

# Initialize IAM client
sts = boto3.client('sts')

# ARN of the role to assume
role_arn = 'arn:aws:iam::391693853455:role/test_iam_role_s3'

# Assume role
response = sts.assume_role(
    RoleArn=role_arn,
    RoleSessionName='AssumeRoleSession'
)

# Extract temporary credentials
credentials = response['Credentials']
access_key_id = credentials['AccessKeyId']
secret_access_key = credentials['SecretAccessKey']
session_token = credentials['SessionToken']

# Use temporary credentials to interact with AWS services
s3 = boto3.client('s3',
                  aws_access_key_id=access_key_id,
                  aws_secret_access_key=secret_access_key,
                  aws_session_token=session_token)

# List buckets (just an example of interacting with S3)
buckets = s3.list_buckets()
for bucket in buckets['Buckets']:
    print(bucket['Name'])
